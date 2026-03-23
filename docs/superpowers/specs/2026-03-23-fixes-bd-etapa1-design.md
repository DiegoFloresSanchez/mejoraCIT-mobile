# Spec: Fixes de Base de Datos — Etapa 1

**Fecha:** 2026-03-23
**Proyecto:** MejoraCit Mobile
**Estado:** Aprobado

---

## Contexto

Durante la revisión inicial del proyecto se identificaron 10 problemas en la base de datos Supabase. Esta spec cubre la Etapa 1: correcciones puras de base de datos sin cambios de modelo estructural.

Problemas que resuelve esta etapa:
- Filtro `downvotes > 3` aplicado en cliente en lugar del servidor
- Política RLS UPDATE permite a cualquier usuario autenticado modificar cualquier campo de cualquier reporte
- Tabla `profiles` sin trigger de creación automática al registrar usuarios
- Políticas SELECT duplicadas en `profiles`
- Sin historial de migraciones

---

## Cambios

### 1. Vista `public_incidents` — filtro server-side

**Problema:** El filtro `downvotes <= 3` vive en `homeScreen.js:127`. Quien consulte la API directamente ve todos los reportes, incluso los rechazados por la comunidad.

**Solución:** Redefinir la vista con `WHERE downvotes <= 3` y agregar `downvotes` a las columnas expuestas.

```sql
CREATE OR REPLACE VIEW public_incidents AS
SELECT
  id,
  type,
  description,
  severity,
  status,
  upvotes,
  downvotes,
  created_at,
  ST_Y(location::geometry) AS lat,
  ST_X(location::geometry) AS lng
FROM incidents
WHERE downvotes <= 3;
```

**Cambio en app:** Eliminar el `.filter(inc => (inc.downvotes || 0) <= 3)` en `homeScreen.js`.

---

### 2. RLS UPDATE en `incidents` — función RPC de votación

**Problema:** La política "Admins pueden actualizar todo" permite que cualquier usuario autenticado modifique cualquier campo de cualquier reporte (type, description, status, etc.).

**Solución en tres partes:**

#### 2a. Eliminar la política existente
```sql
DROP POLICY "Admins pueden actualizar todo" ON incidents;
```

#### 2b. Crear política UPDATE restringida al dueño
```sql
CREATE POLICY "Dueño puede editar su propio reporte"
ON incidents FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);
```

#### 2c. Función RPC `vote_incident` con SECURITY DEFINER
La votación (upvotes/downvotes) necesita que usuarios anónimos y autenticados puedan incrementar contadores sin tener permiso UPDATE general sobre la tabla.

```sql
CREATE OR REPLACE FUNCTION vote_incident(
  incident_id uuid,
  vote_type text  -- 'up' o 'down'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF vote_type = 'up' THEN
    UPDATE incidents SET upvotes = upvotes + 1 WHERE id = incident_id;
  ELSIF vote_type = 'down' THEN
    UPDATE incidents SET downvotes = downvotes + 1 WHERE id = incident_id;
  ELSE
    RAISE EXCEPTION 'vote_type must be ''up'' or ''down''';
  END IF;
END;
$$;

-- Dar acceso a usuarios anónimos y autenticados
GRANT EXECUTE ON FUNCTION vote_incident(uuid, text) TO anon, authenticated;
```

**Cambio en app (`homeScreen.js`):** Reemplazar la llamada `.update()` directa por `.rpc()`:

```js
// Antes:
const { error } = await supabase
  .from('incidents')
  .update({ [column]: newValue })
  .eq('id', id);

// Después:
const { error } = await supabase
  .rpc('vote_incident', { incident_id: id, vote_type: type });
```

La actualización local del estado (`setSelectedIncident`) ya no necesita calcular `newValue` manualmente — se hace un `fetchIncidents()` al terminar (ya existe).

---

### 3. Trigger `on_auth_user_created` para `profiles`

**Problema:** Al registrarse un usuario via `supabase.auth.signUp`, no se crea ningún registro en `public.profiles`. Los perfiles solo existen si se insertan manualmente.

**Solución:**

```sql
-- Función que crea el perfil automáticamente
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'full_name',
    'user'
  );
  RETURN NEW;
END;
$$;

-- Trigger que la dispara al crear un usuario
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();
```

**Cambio en app:** Ninguno. El registro ya envía `full_name` en `options.data` — el trigger lo captura desde `raw_user_meta_data`.

---

### 4. Limpiar políticas duplicadas en `profiles`

**Problema:** Existen dos políticas SELECT idénticas con nombres distintos.

**Solución:**
```sql
DROP POLICY "Users can view own profile" ON profiles;
-- Se conserva: "Los usuarios pueden ver su propio perfil"
```

---

### 5. Archivo de migración histórica

Aplicar todos los cambios via MCP Supabase y guardar el SQL completo en:
`supabase/migrations/20260323000000_fixes_etapa1.sql`

Este archivo sirve como registro histórico. No requiere Supabase CLI para aplicarse.

---

## Cambios en código (app)

| Archivo | Cambio |
|---------|--------|
| `src/screens/homeScreen.js` | Eliminar filtro `.filter(inc => (inc.downvotes \|\| 0) <= 3)` |
| `src/screens/homeScreen.js` | Reemplazar `.update()` en `handleVote` por `.rpc('vote_incident', ...)` |

---

## Orden de aplicación

1. Redefinir vista `public_incidents`
2. Eliminar política UPDATE antigua
3. Crear política UPDATE para dueño
4. Crear función `vote_incident`
5. Crear función + trigger `on_auth_user_created`
6. Eliminar política duplicada en `profiles`
7. Guardar migración en `supabase/migrations/`
8. Actualizar `homeScreen.js`

---

## Criterios de éxito

- [ ] Un usuario anónimo puede votar (via RPC) sin error
- [ ] Un usuario autenticado no puede modificar `type` o `description` de un reporte ajeno
- [ ] Al registrar un usuario nuevo, se crea automáticamente su perfil en `profiles`
- [ ] La vista `public_incidents` no devuelve incidentes con `downvotes > 3`
- [ ] El filtro en `homeScreen.js` está eliminado
- [ ] Solo existe una política SELECT en `profiles`
