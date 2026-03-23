# Fixes de Base de Datos Etapa 1 — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corregir 5 problemas de seguridad y consistencia en la base de datos Supabase de MejoraCit, y actualizar el código de la app para usar la nueva función RPC de votación.

**Architecture:** Todos los cambios de BD se aplican via MCP Supabase (`mcp__supabase__execute_sql`) en una sola sesión antes de tocar el código. El código de la app (`homeScreen.js`) se actualiza después, una vez que la migración está confirmada. El SQL completo se guarda en `supabase/migrations/` como registro histórico.

**Tech Stack:** Supabase (PostgreSQL + RLS + PostGIS), React Native, Expo, `@supabase/supabase-js`

**Spec:** `docs/superpowers/specs/2026-03-23-fixes-bd-etapa1-design.md`

**Proyecto Supabase ID:** `uipztpgrmttfrcginnkz`

---

## Archivos que se tocan

| Archivo | Acción | Razón |
|---------|--------|-------|
| `supabase/migrations/20260323000000_fixes_etapa1.sql` | Crear | Registro histórico de la migración |
| `src/screens/homeScreen.js` | Modificar líneas 58-90, 145, 153 | Usar RPC en lugar de `.update()`, eliminar filtro cliente |

---

## Task 1: Redefinir vista `public_incidents`

**Archivos:** ninguno (SQL directo)

- [ ] **Paso 1: Verificar estado actual de la vista**

Ejecutar via MCP `mcp__supabase__execute_sql` con project_id `uipztpgrmttfrcginnkz`:
```sql
SELECT definition FROM pg_views WHERE viewname = 'public_incidents';
```
Esperado: definición actual sin `WHERE downvotes <= 3` y sin columna `downvotes`.

- [ ] **Paso 2: Aplicar nueva definición de vista**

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

- [ ] **Paso 3: Verificar que el filtro funciona**

```sql
SELECT COUNT(*) FROM public_incidents WHERE downvotes > 3;
```
Esperado: `0`

- [ ] **Paso 4: Verificar que `downvotes` está expuesto**

```sql
SELECT downvotes FROM public_incidents LIMIT 1;
```
Esperado: fila con valor numérico (no error de columna inexistente).

---

## Task 2: Corregir política RLS UPDATE en `incidents`

**Archivos:** ninguno (SQL directo)

- [ ] **Paso 1: Confirmar nombre exacto de la política a eliminar**

```sql
SELECT policyname FROM pg_policies
WHERE tablename = 'incidents' AND cmd = 'UPDATE';
```
Esperado: `"Admins pueden actualizar todo"` (exactamente ese string).

- [ ] **Paso 2: Eliminar política incorrecta**

```sql
DROP POLICY IF EXISTS "Admins pueden actualizar todo" ON incidents;
```

- [ ] **Paso 3: Crear política restrictiva para el dueño**

```sql
CREATE POLICY "Dueño puede editar su propio reporte"
ON incidents FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);
```

- [ ] **Paso 4: Verificar que solo queda una política UPDATE**

```sql
SELECT policyname FROM pg_policies
WHERE tablename = 'incidents' AND cmd = 'UPDATE';
```
Esperado: exactamente `"Dueño puede editar su propio reporte"`.

---

## Task 3: Crear función RPC `vote_incident`

**Archivos:** ninguno (SQL directo)

- [ ] **Paso 1: Crear la función con SECURITY DEFINER**

```sql
CREATE OR REPLACE FUNCTION vote_incident(
  incident_id uuid,
  vote_type text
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
```

- [ ] **Paso 2: Otorgar permisos de ejecución**

```sql
GRANT EXECUTE ON FUNCTION vote_incident(uuid, text) TO anon, authenticated;
```

- [ ] **Paso 3: Verificar que la función existe y tiene los permisos correctos**

```sql
SELECT routine_name, security_type
FROM information_schema.routines
WHERE routine_name = 'vote_incident' AND routine_schema = 'public';
```
Esperado: una fila con `security_type = 'DEFINER'`.

- [ ] **Paso 4: Probar la función con un incidente real**

```sql
-- Obtener un ID válido
SELECT id, upvotes FROM incidents LIMIT 1;
```
Luego con ese id:
```sql
SELECT vote_incident('<id-obtenido>', 'up');
SELECT upvotes FROM incidents WHERE id = '<id-obtenido>';
```
Esperado: `upvotes` incrementó en 1.

- [ ] **Paso 5: Probar que valida `vote_type` inválido**

```sql
SELECT vote_incident('<id-obtenido>', 'lateral');
```
Esperado: error `"vote_type inválido: lateral"`.

---

## Task 4: Crear trigger `on_auth_user_created` y backfill

**Archivos:** ninguno (SQL directo)

- [ ] **Paso 1: Verificar cuántos usuarios existen sin perfil**

```sql
SELECT COUNT(*)
FROM auth.users
LEFT JOIN profiles ON auth.users.id = profiles.id
WHERE profiles.id IS NULL;
```
Esperado: número > 0 (usuarios sin perfil).

- [ ] **Paso 2: Crear la función trigger**

```sql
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
```

- [ ] **Paso 3: Crear el trigger en `auth.users`**

```sql
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();
```

- [ ] **Paso 4: Backfill de usuarios existentes sin perfil**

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

- [ ] **Paso 5: Verificar que todos los usuarios tienen perfil**

```sql
SELECT COUNT(*)
FROM auth.users
LEFT JOIN profiles ON auth.users.id = profiles.id
WHERE profiles.id IS NULL;
```
Esperado: `0`.

---

## Task 5: Limpiar política duplicada en `profiles`

**Archivos:** ninguno (SQL directo)

- [ ] **Paso 1: Verificar las políticas actuales**

```sql
SELECT policyname FROM pg_policies WHERE tablename = 'profiles';
```
Esperado: dos filas (`"Los usuarios pueden ver su propio perfil"` y `"Users can view own profile"`).

- [ ] **Paso 2: Eliminar la duplicada en inglés**

```sql
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
```

- [ ] **Paso 3: Verificar que solo queda una**

```sql
SELECT policyname FROM pg_policies WHERE tablename = 'profiles';
```
Esperado: exactamente `"Los usuarios pueden ver su propio perfil"`.

---

## Task 6: Guardar migración histórica

**Archivos:** `supabase/migrations/20260323000000_fixes_etapa1.sql` (crear)

- [ ] **Paso 1: Crear el archivo de migración con el SQL completo**

Crear `supabase/migrations/20260323000000_fixes_etapa1.sql` con este contenido:

```sql
-- MejoraCit — Migración Etapa 1: Fixes de BD
-- Fecha: 2026-03-23
-- Aplicada manualmente via Supabase MCP. Este archivo es registro histórico.

-- 1. Vista public_incidents con filtro server-side y columna downvotes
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

-- 2a. Eliminar política UPDATE incorrecta
DROP POLICY "Admins pueden actualizar todo" ON incidents;

-- 2b. Política UPDATE restringida al dueño
CREATE POLICY "Dueño puede editar su propio reporte"
ON incidents FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- 2c. Función RPC para votación (SECURITY DEFINER salta RLS intencionalmente)
CREATE OR REPLACE FUNCTION vote_incident(
  incident_id uuid,
  vote_type text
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

GRANT EXECUTE ON FUNCTION vote_incident(uuid, text) TO anon, authenticated;

-- 3. Trigger auto-creación de perfil al registrar usuario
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

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- 4. Backfill de usuarios existentes sin perfil
INSERT INTO public.profiles (id, full_name, role)
SELECT
  id,
  raw_user_meta_data->>'full_name',
  'user'
FROM auth.users
WHERE id NOT IN (SELECT id FROM public.profiles)
ON CONFLICT (id) DO NOTHING;

-- 5. Eliminar política SELECT duplicada en profiles
DROP POLICY "Users can view own profile" ON profiles;
```

- [ ] **Paso 2: Commit del archivo de migración**

```bash
git add supabase/migrations/20260323000000_fixes_etapa1.sql
git commit -m "chore: agregar registro histórico de migración etapa 1"
```

---

## Task 7: Actualizar `homeScreen.js`

**Archivos:** `src/screens/homeScreen.js` (modificar)

- [ ] **Paso 1: Eliminar el filtro cliente en línea 127**

En `src/screens/homeScreen.js`, en la función de render del `MapView`, cambiar:

```js
// ANTES (línea ~126-127):
{incidents
  .filter(inc => (inc.downvotes || 0) <= 3)
  .map((incident) => (

// DESPUÉS:
{incidents
  .map((incident) => (
```

- [ ] **Paso 2: Reemplazar la función `handleVote` completa (líneas 58-90)**

```js
// REEMPLAZAR TODA LA FUNCIÓN handleVote con:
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

- [ ] **Paso 3: Actualizar los call sites de `handleVote` en el JSX**

Buscar en el JSX las dos llamadas a `handleVote` y actualizar:

```js
// ANTES:
onPress={() => handleVote(selectedIncident.id, selectedIncident.upvotes, 'up')}
// DESPUÉS:
onPress={() => handleVote(selectedIncident.id, 'up')}

// ANTES:
onPress={() => handleVote(selectedIncident.id, selectedIncident.downvotes, 'down')}
// DESPUÉS:
onPress={() => handleVote(selectedIncident.id, 'down')}
```

- [ ] **Paso 4: Verificar que no quedan referencias al `.update()` de votos**

Confirmar que la función `handleVote` ya no contiene:
- `supabase.from('incidents').update`
- `currentCount`
- `newValue`
- `.filter(inc => (inc.downvotes`

- [ ] **Paso 5: Commit**

```bash
git add src/screens/homeScreen.js
git commit -m "refactor: votación usa RPC vote_incident, filtro downvotes movido a BD"
```

---

## Task 8: Verificación final de criterios de éxito

- [ ] **Criterio 1:** Vista filtra correctamente
```sql
SELECT COUNT(*) FROM public_incidents WHERE downvotes > 3;
-- Esperado: 0
```

- [ ] **Criterio 2:** `downvotes` está expuesto en la vista
```sql
SELECT id, downvotes FROM public_incidents LIMIT 3;
-- Esperado: filas con valores numéricos
```

- [ ] **Criterio 3:** Todos los usuarios tienen perfil
```sql
SELECT COUNT(*)
FROM auth.users
LEFT JOIN profiles ON auth.users.id = profiles.id
WHERE profiles.id IS NULL;
-- Esperado: 0
```

- [ ] **Criterio 4:** Solo existe la política UPDATE correcta en incidents
```sql
SELECT policyname FROM pg_policies
WHERE tablename = 'incidents' AND cmd = 'UPDATE';
-- Esperado: "Dueño puede editar su propio reporte"
```

- [ ] **Criterio 5:** Solo existe una política SELECT en profiles
```sql
SELECT policyname FROM pg_policies WHERE tablename = 'profiles';
-- Esperado: exactamente una fila
```

- [ ] **Criterio 6:** El filtro cliente ya no existe en `homeScreen.js`

Buscar en el archivo:
```
.filter(inc => (inc.downvotes
```
Esperado: sin resultados.

- [ ] **Criterio 7:** La función `handleVote` usa RPC

Buscar en el archivo:
```
rpc('vote_incident'
```
Esperado: una coincidencia dentro de `handleVote`.

- [ ] **Criterio 8:** Rol `anon` tiene permiso de ejecutar `vote_incident`

```sql
SELECT grantee, privilege_type
FROM information_schema.routine_privileges
WHERE routine_name = 'vote_incident'
  AND grantee IN ('anon', 'authenticated');
```
Esperado: 2 filas, una para `anon` y otra para `authenticated`, ambas con `EXECUTE`.
