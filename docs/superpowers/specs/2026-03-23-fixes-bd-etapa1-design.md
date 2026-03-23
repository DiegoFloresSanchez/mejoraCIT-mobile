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

**Cambio en app:** Eliminar el `.filter(inc => (inc.downvotes || 0) <= 3)` en `homeScreen.js:127`.

> **Nota:** `downvotes` debe incluirse en la vista porque la UI del panel de detalle lo muestra en el botón "Ya no (N)". Si se omite de la vista, el contador de downvotes aparecería como `undefined` en pantalla.

---

### 2. RLS UPDATE en `incidents` — función RPC de votación

**Problema:** La política "Admins pueden actualizar todo" permite que cualquier usuario autenticado modifique cualquier campo de cualquier reporte (type, description, status, etc.).

**Solución en tres partes:**

#### 2a. Eliminar la política existente

El nombre exacto de la política fue confirmado via `pg_policies`:

```sql
-- Verificación previa (confirmar nombre):
-- SELECT policyname FROM pg_policies WHERE tablename = 'incidents' AND cmd = 'UPDATE';
-- Resultado confirmado: "Admins pueden actualizar todo"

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

`SECURITY DEFINER` hace que la función se ejecute con los permisos del creador (postgres), saltando RLS. Esto es intencional y necesario para que usuarios anónimos puedan votar. El riesgo operacional es que si el owner de la función cambia, la votación podría fallar — este comportamiento queda documentado aquí.

El incremento `upvotes = upvotes + 1` en PostgreSQL es atómico a nivel de fila dentro de una transacción. No es necesario `SELECT FOR UPDATE` para este caso de uso.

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
  IF vote_type NOT IN ('up', 'down') THEN
    RAISE EXCEPTION 'vote_type inválido: %. Debe ser ''up'' o ''down''', vote_type;
  END IF;

  IF vote_type = 'up' THEN
    UPDATE incidents SET upvotes = upvotes + 1 WHERE id = incident_id;
  ELSE
    UPDATE incidents SET downvotes = downvotes + 1 WHERE id = incident_id;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Incidente no encontrado: %', incident_id;
  END IF;
END;
$$;

-- Dar acceso a usuarios anónimos y autenticados
GRANT EXECUTE ON FUNCTION vote_incident(uuid, text) TO anon, authenticated;
```

**Cambio en app (`homeScreen.js`):** Reemplazar la lógica completa de `handleVote`:

```js
// ANTES (líneas 58-90):
const handleVote = async (id, currentCount, type) => {
  ...
  const column = type === 'up' ? 'upvotes' : 'downvotes';
  const newValue = (currentCount || 0) + 1;
  const { error } = await supabase
    .from('incidents')
    .update({ [column]: newValue })
    .eq('id', id);
  ...
  setSelectedIncident({ ...selectedIncident, [column]: newValue });
  fetchIncidents();
};

// DESPUÉS:
const handleVote = async (id, type) => {
  if (votedIds.includes(id)) {
    return Alert.alert("Aviso", "Ya participaste en este reporte con esta cuenta/dispositivo.");
  }

  try {
    const { error } = await supabase
      .rpc('vote_incident', { incident_id: id, vote_type: type });

    if (error) throw error;

    const key = await getStorageKey();
    const newVoted = [...votedIds, id];
    setVotedIds(newVoted);
    await AsyncStorage.setItem(key, JSON.stringify(newVoted));

    // Actualización optimista: +1 local, fetchIncidents sincroniza el valor real
    const column = type === 'up' ? 'upvotes' : 'downvotes';
    setSelectedIncident(prev => ({ ...prev, [column]: (prev[column] || 0) + 1 }));

    Alert.alert("¡Éxito!", "Voto sincronizado.");
    fetchIncidents();
  } catch (e) {
    Alert.alert("Error", "No se pudo registrar el voto.");
  }
};
```

Los call sites en JSX también cambian: `handleVote(id, upvotes, 'up')` → `handleVote(id, 'up')` y `handleVote(id, downvotes, 'down')` → `handleVote(id, 'down')`.

El RPC retorna `void` — la actualización optimista usa `+1` local y `fetchIncidents()` sincroniza el valor real del servidor.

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

**Backfill de usuarios existentes:** Hay 12 usuarios registrados antes de crear el trigger. Se deben insertar sus perfiles en la misma migración:

```sql
INSERT INTO public.profiles (id, full_name, role)
SELECT
  id,
  raw_user_meta_data->>'full_name',
  'user'
FROM auth.users
WHERE id NOT IN (SELECT id FROM public.profiles)
ON CONFLICT (id) DO NOTHING;
```

**Cambio en app:** Ninguno. El registro ya envía `full_name` en `options.data` — el trigger lo captura desde `raw_user_meta_data`.

**Verificación:** Tras la migración, ejecutar:
```sql
SELECT COUNT(*) FROM auth.users u
LEFT JOIN profiles p ON p.id = u.id
WHERE p.id IS NULL;
-- Debe retornar 0
```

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

Los pasos 1-7 son una sola migración atómica que se aplica antes de tocar el código de la app.

1. Redefinir vista `public_incidents` (con filtro y columna `downvotes`)
2. Eliminar política UPDATE antigua en `incidents`
3. Crear política UPDATE para dueño en `incidents`
4. Crear función `vote_incident` + GRANT
5. Crear función `handle_new_user` + trigger `on_auth_user_created`
6. Backfill de usuarios existentes sin perfil
7. Eliminar política duplicada en `profiles`
8. Guardar `supabase/migrations/20260323000000_fixes_etapa1.sql`
9. Actualizar `homeScreen.js` (después de que la migración esté aplicada)

---

## Criterios de éxito

- [ ] `SELECT * FROM public_incidents WHERE downvotes > 3` devuelve 0 filas
- [ ] `SELECT downvotes FROM public_incidents LIMIT 1` no devuelve `null` (columna expuesta)
- [ ] `SELECT COUNT(*) FROM auth.users LEFT JOIN profiles ON auth.users.id = profiles.id WHERE profiles.id IS NULL` devuelve 0
- [ ] `SELECT policyname FROM pg_policies WHERE tablename='incidents' AND cmd='UPDATE'` devuelve solo "Dueño puede editar su propio reporte"
- [ ] `SELECT policyname FROM pg_policies WHERE tablename='profiles'` devuelve exactamente una política
- [ ] Llamar `supabase.rpc('vote_incident', { incident_id: '<id>', vote_type: 'up' })` sin sesión no retorna error
- [ ] El filtro `.filter(inc => ...)` ya no existe en `homeScreen.js`
