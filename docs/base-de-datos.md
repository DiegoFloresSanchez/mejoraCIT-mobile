# MejoraCit — Documentación de Base de Datos (Supabase)

> Proyecto Supabase: `mejoraCit` | ID: `uipztpgrmttfrcginnkz` | Región: us-east-1
> Generado: 2026-03-23

---

## Tablas

### `incidents` (32 registros)

Tabla principal. RLS **habilitado**. Almacena todos los reportes ciudadanos.

| Columna | Tipo | Nullable | Default | Notas |
|---------|------|----------|---------|-------|
| `id` | uuid | NO | `gen_random_uuid()` | PK |
| `tracking_id` | text | SÍ | hex random 8 chars | UNIQUE. El cliente genera `MC-XXXX` (override) |
| `type` | enum `incident_type` | NO | — | Ver enums |
| `severity` | enum `incident_severity` | SÍ | `'low'` | Ver enums |
| `description` | text | SÍ | — | MAX 500 chars (CHECK constraint) |
| `location` | geography | NO | — | Campo PostGIS (POINT). Redundante con lat/lng |
| `media_urls` | text[] | SÍ | — | Array de URLs (no usado en app actualmente) |
| `status` | enum `incident_status` | SÍ | `'pending'` | Ver enums |
| `upvotes` | integer | SÍ | `0` | Votos positivos |
| `downvotes` | integer | SÍ | `0` | Votos negativos. Si > 3 → ocultar en mapa |
| `is_anonymous` | boolean | SÍ | `true` | `false` si hay `user_id` |
| `created_at` | timestamptz | SÍ | `now()` | Fecha de creación |
| `updated_at` | timestamptz | SÍ | `now()` | No se actualiza automáticamente (sin trigger) |
| `assigned_to` | text | SÍ | — | Sistema de despacho (no usado en app) |
| `lat` | float8 | SÍ | — | Latitud duplicada (también en `location`) |
| `lng` | float8 | SÍ | — | Longitud duplicada (también en `location`) |
| `user_id` | uuid | SÍ | — | FK → `auth.users.id` |

**Foreign Keys:**
- `incidents.user_id` → `auth.users.id`

---

### `profiles` (12 registros)

Perfil extendido de usuarios autenticados. RLS **habilitado**.

| Columna | Tipo | Nullable | Default | Notas |
|---------|------|----------|---------|-------|
| `id` | uuid | NO | — | PK, FK → `auth.users.id` |
| `full_name` | text | SÍ | — | Nombre del usuario |
| `updated_at` | timestamptz | SÍ | `now()` | |
| `role` | text | SÍ | `'user'` | CHECK: admin \| user \| moderator |

**Foreign Keys:**
- `profiles.id` → `auth.users.id`

---

### `spatial_ref_sys` (sistema PostGIS)

Tabla de referencia de coordenadas espaciales. No se usa directamente en la app. RLS **deshabilitado**.

---

## Enums

### `incident_type`
| Valor | Pantalla | Descripción |
|-------|----------|-------------|
| `accident` | Accidente | Accidente de tráfico |
| `pothole` | Bache | Bache en la vía |
| `crime` | Policía | Situación de seguridad |
| `lighting` | Luminaria | Falla de alumbrado |
| `garbage` | Basura | Residuos en vía pública |
| `other` | — | Otro (no expuesto en UI) |
| `flood` | — | Inundación (no expuesto en UI) |

### `incident_severity`
`low` | `medium` | `high` | `critical`

> La app siempre envía `'medium'`. Los marcadores se colorean por `high` vs el resto.

### `incident_status`
`pending` | `confirmed` | `false` | `resolved`

> La app siempre envía `'pending'`. No hay UI para cambiar el estado.

---

## Vistas

### `public_incidents`

Vista pública que expone coordenadas calculadas desde el campo geográfico:

```sql
SELECT
  id, type, description, severity, status,
  upvotes, created_at,
  ST_Y(location::geometry) AS lat,
  ST_X(location::geometry) AS lng
FROM incidents;
```

**Nota importante:** La vista NO filtra por `downvotes > 3`. Ese filtro se aplica en el cliente (`homeScreen.js:127`). La vista también omite: `tracking_id`, `media_urls`, `assigned_to`, `user_id`, `is_anonymous`, `updated_at`, `downvotes`.

### `geography_columns` / `geometry_columns` (sistema PostGIS)

Vistas de metadatos de PostGIS. No relevantes para la app.

---

## Políticas RLS

### Tabla `incidents`

| Política | Operación | Roles | Condición |
|----------|-----------|-------|-----------|
| "Lectura pública de incidentes" | SELECT | anon + authenticated | `true` (sin restricción) |
| "Cualquiera puede crear reportes" | INSERT | anon + authenticated | `with_check: true` |
| "Admins pueden actualizar todo" | UPDATE | public | `auth.role() = 'authenticated'` |

> **Problema:** La política de UPDATE está mal nombrada. Permite que **cualquier usuario autenticado** actualice cualquier incidente, no solo admins. Esto es lo que permite el sistema de votación actual.

### Tabla `profiles`

| Política | Operación | Roles | Condición |
|----------|-----------|-------|-----------|
| "Los usuarios pueden ver su propio perfil" | SELECT | public | `auth.uid() = id` |
| "Users can view own profile" | SELECT | public | `auth.uid() = id` |

> **Problema:** Hay dos políticas SELECT idénticas con nombres diferentes (una en español, otra en inglés). Solo se necesita una.
> **Problema:** No hay política de INSERT ni UPDATE para `profiles`. Los perfiles no se crean automáticamente al registrar un usuario (no hay trigger `on_auth_user_created`).

---

## Inconsistencias y Observaciones

| # | Problema | Impacto |
|---|---------|---------|
| 1 | `updated_at` no se actualiza con trigger | Los timestamps de actualización quedan desactualizados |
| 2 | Datos de coordenadas duplicados (`location` + `lat`/`lng`) | Doble escritura, posible inconsistencia si difieren |
| 3 | Filtro `downvotes > 3` está en el cliente, no en la vista | Si alguien consulta la API directamente, ve todos los incidentes |
| 4 | Política UPDATE para incidents permite a cualquier usuario autenticado modificar cualquier reporte | Riesgo de manipulación de votos o datos |
| 5 | Tabla `profiles` sin políticas INSERT/UPDATE y sin trigger de creación | Los perfiles no se crean al registrarse |
| 6 | Políticas duplicadas en `profiles` | Ruido, dificulta mantenimiento |
| 7 | `tracking_id` generado diferente en cliente (`MC-XXXX`) vs BD (hex 8 chars) | El default de BD nunca se usa; el cliente siempre sobreescribe |
| 8 | `media_urls` existe en BD pero no hay UI para subir imágenes (`expo-image-picker` está instalado pero sin usar) | Feature incompleta |
| 9 | Tipos `other` y `flood` existen en el enum pero no en la UI de reportes | Dead code en BD |
| 10 | Sin migraciones registradas | El esquema fue creado directamente en el dashboard, sin historial versionado |

---

## Diagrama de Relaciones

```
auth.users (Supabase Auth)
    │
    ├──(1:1)── profiles
    │            └── id, full_name, role (admin|user|moderator)
    │
    └──(1:N)── incidents
                 └── id, type, severity, status, location, lat, lng,
                     upvotes, downvotes, is_anonymous, tracking_id, ...

Vista: public_incidents ← SELECT sobre incidents (sin downvotes, sin user_id)
```

---

## Funciones / Edge Functions

No hay funciones PostgreSQL personalizadas ni Edge Functions desplegadas actualmente.

No hay migraciones registradas en Supabase (esquema creado manualmente vía dashboard).
