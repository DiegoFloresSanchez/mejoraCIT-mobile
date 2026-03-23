# MejoraCit — Documentación General del Proyecto

> Generado: 2026-03-23

## ¿Qué es MejoraCit?

Aplicación móvil de reporte ciudadano de incidentes urbanos en Puebla, México. Los usuarios pueden marcar problemas en el mapa (baches, basura, accidentes, etc.) y la comunidad puede votar para confirmar o rechazar cada reporte.

---

## Stack Tecnológico

| Capa | Tecnología | Versión |
|------|-----------|---------|
| Framework móvil | Expo (React Native) | ~54.0.33 |
| UI | React | 19.1.0 |
| Navegación | React Navigation Stack | ^7.7.1 |
| Backend / Auth / DB | Supabase | ^2.95.3 |
| Mapas | react-native-maps | 1.20.1 |
| Ubicación GPS | expo-location | ~19.0.8 |
| Persistencia local | AsyncStorage | 2.2.0 |
| Íconos | @expo/vector-icons (Ionicons, MaterialCommunityIcons) | — |

---

## Estructura de Archivos

```
mejoraCIT-mobile/
├── App.js                      # Raíz: navegación + listener de sesión
├── index.js                    # Entry point de Expo
├── src/
│   ├── supabaseClient.js       # Instancia Supabase (singleton)
│   └── screens/
│       ├── loginScreen.js      # Login + acceso como invitado
│       ├── signupScreen.js     # Registro de nuevos usuarios
│       ├── homeScreen.js       # Mapa con marcadores + votación
│       └── reportScreen.js     # Formulario de nuevo reporte
└── docs/                       # Esta documentación
```

---

## Flujo de Navegación

```
App.js (lee sesión)
    │
    ├── sin sesión → Login
    │       ├── → SignUp (registro)
    │       └── → Home (como invitado, sin sesión)
    │
    └── con sesión → Home
                        └── → Report (nuevo incidente)
```

El navegador es un **Stack Navigator**. El estado de sesión se escucha con `onAuthStateChange` y actualiza `initialRouteName` en cada cambio.

---

## Pantallas

### `loginScreen.js`
- Formulario email/password con `supabase.auth.signInWithPassword`
- Botón "Continuar como invitado" → navega a Home sin sesión (acceso anónimo)
- Toggle para mostrar/ocultar contraseña

### `signupScreen.js`
- Campos: Nombre completo, Email, Contraseña (mín. 8 chars)
- Usa `supabase.auth.signUp` con `options.data.full_name`
- Detecta email ya registrado (error code 422 o mensaje "already registered")
- Maneja caso de email pendiente de confirmación (`session === null`)

### `homeScreen.js`
- **Mapa** centrado en Puebla (19.0413, -98.2062) con Google Maps provider
- Lee incidentes de la vista `public_incidents`
- **Filtro cliente**: oculta marcadores con `downvotes > 3` (redundante con la vista)
- Marcadores coloreados: rojo si `severity === 'high'`, naranja para el resto
- Al tocar un marcador → panel inferior con tipo, descripción y botones de voto
- **Votación**: un voto por incidente por cuenta (AsyncStorage como registro local)
- FAB "+" → navega a Report pasando `latitude` y `longitude` actuales
- Botón de geolocalización → centra el mapa en la ubicación del dispositivo

### `reportScreen.js`
- Selección de categoría en grid 2 columnas (no hay campo de texto libre)
- Categorías: Bache (pothole), Policía (crime), Basura (garbage), Accidente (accident), Luminaria (lighting)
- Severity fija: `'medium'`
- Description autogenerada: `"Reporte de {nombre} en Puebla"`
- `tracking_id` generado en cliente: `MC-{número 4 dígitos}`
- Tras enviar, resetea el stack de navegación a Home

---

## Sistema de Votación

| Escenario | Clave AsyncStorage |
|-----------|-------------------|
| Usuario autenticado | `@voted_user_{userId}` |
| Invitado / anónimo | `@voted_guest` |

- Los IDs votados se guardan como array JSON
- La actualización de `upvotes`/`downvotes` se hace directo en la tabla `incidents`
- **Limitación**: un usuario invitado tiene una sola clave por dispositivo (todos los reportes comparten la misma lista de votados)

---

## Variables de Entorno

Archivo `.env` requerido en la raíz:

```
EXPO_PUBLIC_SUPABASE_URL=<url-del-proyecto>
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
```

Accedidas via `process.env.EXPO_PUBLIC_*` en `src/supabaseClient.js`.

---

## Comandos

```bash
npm start        # Expo dev server (QR code)
npm run android  # Emulador Android
npm run ios      # Simulador iOS
npm run web      # Navegador web
```
