# MejoraCIT Mobile PWA — Diseño de Migración

**Fecha:** 2026-05-14  
**Alcance:** Migrar la app React Native (Expo) a una PWA React + Vite instalable en móvil, eliminando toda dependencia de Supabase. La PWA se conecta al backend Express ya existente en el servidor.

---

## Contexto

El servidor `104.129.131.121` ya tiene corriendo:

| Servicio | Imagen/Tech | Acceso |
|---|---|---|
| Nginx + SSL | nginx:alpine | Puerto 80/443 público |
| Express API | Node.js custom | Interno, `/api/*` |
| PostgreSQL 15 + PostGIS | postgis/postgis:15-3.3 | Interno |
| MinIO (storage) | minio/minio | Puerto 9001 consola |

El sistema admin (`https://104-129-131-121.us-tx-cloud-xip.com/`) ya usa esta infraestructura. La PWA móvil se integra en el mismo stack sin duplicar servicios.

---

## Arquitectura

```
Ciudadano (móvil/navegador)
  ↓ HTTPS
Nginx (ya existente)
  ├── /          → dist/ (admin web, sin cambios)
  ├── /app/      → dist-mobile/ (nueva PWA ciudadana)
  └── /api/      → Express API :3001
                      ├── /api/auth/*         (ya existe — login)
                      ├── /api/mobile/*       (NUEVO — rutas ciudadanas)
                      └── /api/incidents/*    (ya existe — solo admin)
                      ↓
                  PostgreSQL (tabla incidents, tabla profiles)
                  MinIO (bucket incidents-media, ya existe)
```

---

## Parte 1: Backend — Nuevas rutas móviles

### Archivo nuevo: `api/src/routes/mobile.js`

No usa `requireAdmin`. Auth opcional vía JWT cuando el usuario tiene sesión.

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| POST | `/api/mobile/auth/signup` | No | Registro ciudadano (role='user') |
| GET | `/api/mobile/incidents` | No | Listar incidentes (campos públicos) |
| POST | `/api/mobile/incidents` | Opcional | Crear reporte (anónimo o con cuenta) |
| POST | `/api/mobile/incidents/:id/vote` | No | Votar up/down |
| POST | `/api/mobile/storage/upload` | No | Subir foto → MinIO |

El login reutiliza `/api/auth/login` existente.

### Signup (`POST /api/mobile/auth/signup`)
- Campos: `email`, `password`, `full_name`
- Valida email único en `profiles`
- Hashea password con bcrypt (ya es dependencia)
- Inserta en `profiles` con `role = 'user'`
- Devuelve JWT igual que login

### Listar incidentes (`GET /api/mobile/incidents`)
- Sin paginación compleja — devuelve todos los pendientes/activos
- Campos expuestos: `id`, `type`, `severity`, `description`, `lat`, `lng`, `upvotes`, `downvotes`, `status`, `created_at`, `tracking_id`, `media_urls`
- No expone `user_id`, `assigned_to`, datos de perfil

### Crear incidente (`POST /api/mobile/incidents`)
- Campos: `type`, `lat`, `lng`, `media_urls[]` (opcional)
- `severity` default `'medium'`, `status` default `'pending'`
- `is_anonymous = true` si no hay JWT, `false` si hay JWT válido
- `user_id` = id del usuario si está autenticado, `null` si anónimo
- `tracking_id` generado por el servidor (no por el cliente)
- `location` = `ST_GeomFromText('POINT(lng lat)', 4326)` — requerido por PostGIS

### Votar (`POST /api/mobile/incidents/:id/vote`)
- Body: `{ vote_type: 'up' | 'down' }`
- `UPDATE incidents SET upvotes = upvotes + 1` (o downvotes)
- Sin control de doble voto en servidor — el control sigue en AsyncStorage del cliente

### Upload foto (`POST /api/mobile/storage/upload`)
- Igual que `/api/storage/upload` existente pero sin `requireAdmin`
- Límite 10MB, compresión con sharp (ya instalado)
- Devuelve `{ url }` con la URL pública de MinIO

### Wiring en `index.js`
```js
app.use('/api/mobile', require('./routes/mobile'));
```

### Migración DB (si no existe)
Verificar que `profiles` tenga `email TEXT UNIQUE` y `password_hash TEXT`. Si la migración 001 ya los agregó, no se necesita nada más.

---

## Parte 2: Frontend — React PWA

### Tech stack
| Herramienta | Propósito |
|---|---|
| React 18 + Vite | Base de la app |
| React Router v6 | Navegación entre pantallas |
| vite-plugin-pwa | Manifest + Service Worker (instalable) |
| react-leaflet + Leaflet | Mapa interactivo (sin API key) |
| Tailwind CSS | Estilos (reemplaza StyleSheet de RN) |
| axios | HTTP client con interceptores JWT |

### Estructura del proyecto

```
mobile/                         ← nuevo proyecto (fuera de mejoraCIT-mobile)
  public/
    icons/                      ← iconos PWA (192x192, 512x512)
  src/
    api/
      client.js                 ← axios base con JWT automático
      auth.js                   ← login, signup, getMe
      incidents.js              ← list, create, vote
      storage.js                ← upload foto
    context/
      AuthContext.jsx           ← JWT en localStorage, estado global
    screens/
      LoginScreen.jsx           ← migrado de loginScreen.js
      SignupScreen.jsx          ← migrado de signupScreen.js
      HomeScreen.jsx            ← mapa Leaflet + markers + card detalle
      ReportScreen.jsx          ← selector categoría + foto + enviar
    components/
      IncidentPin.jsx           ← marker personalizado por tipo
      IncidentCard.jsx          ← tarjeta flotante con votos
    App.jsx                     ← React Router, rutas protegidas
    main.jsx
  vite.config.js                ← base: '/app/', PWA plugin
  tailwind.config.js
  package.json
```

### Pantallas y flujo
```
/ (raíz de la PWA = /app/)
  └── No autenticado → LoginScreen
      └── Ir a Signup → SignupScreen
  └── Autenticado o invitado → HomeScreen (mapa)
      └── FAB "+" → ReportScreen
          └── Paso 1: seleccionar categoría
          └── Paso 2: confirmar + foto opcional → POST /api/mobile/incidents
```

### AuthContext
- Lee JWT de `localStorage` al iniciar
- Expone: `user`, `token`, `login(email,pass)`, `signup(...)`, `logout()`
- Interceptor axios: agrega `Authorization: Bearer <token>` automáticamente

### Mapa (HomeScreen)
- `react-leaflet` con OpenStreetMap tiles (sin API key)
- Centro default: Puebla `[19.0413, -98.2062]`
- Markers con color por tipo de incidente
- Click en marker → card flotante con votes
- Botón FAB → ReportScreen

### Build y deploy
```bash
cd mobile
npm run build          # genera dist/
cp -r dist/ /opt/mejoracit/dist-mobile/
```

Nginx agrega bloque para `/app/`:
```nginx
location /app/ {
    alias /usr/share/nginx/html-mobile/;
    try_files $uri $uri/ /app/index.html;
}
```
El Dockerfile de nginx agrega el volumen `./dist-mobile:/usr/share/nginx/html-mobile:ro`.

---

## Parte 3: Eliminación de Supabase

En el proyecto `mejoraCIT-mobile`:
- Eliminar `src/supabaseClient.js`
- Eliminar `@supabase/supabase-js` de `package.json`
- El proyecto React Native queda archivado — el desarrollo continúa en `mobile/`

---

## Variables de entorno

El `.env.production` del servidor ya tiene `JWT_SECRET`, DB credentials y MinIO credentials. La PWA solo necesita:

```env
VITE_API_BASE=https://104-129-131-121.us-tx-cloud-xip.com
```

---

## Fuera de scope

- Notificaciones push
- Modo offline / Service Worker de cache
- Panel de perfil del usuario
- Historial de reportes del usuario
- Recuperación de contraseña
