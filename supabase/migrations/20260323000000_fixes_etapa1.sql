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
DROP POLICY IF EXISTS "Admins pueden actualizar todo" ON incidents;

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
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
