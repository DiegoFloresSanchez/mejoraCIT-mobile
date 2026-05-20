# MejoraCIT Mobile PWA — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the React Native Expo app to a React + Vite PWA that connects to the existing Express/PostgreSQL backend on the server, with zero Supabase dependency.

**Architecture:** New citizen-facing routes (`/api/mobile/*`) are added to the existing Express API Docker container on the server. A new React + Vite PWA is built locally in `mobile/` and deployed to `/opt/mejoracit/dist-mobile/` on the server, served by the existing Nginx container at `/app/`.

**Tech Stack:** Node.js/Express + PostgreSQL (backend additions via SSH), React 18 + Vite + Tailwind CSS + react-leaflet + axios + vite-plugin-pwa (frontend).

---

## File Map

**Server — `/opt/mejoracit/` (via SSH `root@104.129.131.121`)**
- Create: `api/src/routes/mobile.js`
- Modify: `api/src/index.js` — add `app.use('/api/mobile', ...)`
- Modify: `nginx/nginx.conf` — add `/app/` location block
- Modify: `docker-compose.yml` — add `dist-mobile` volume to nginx

**Local — `mobile/` (new project inside `mejoraCIT-mobile/`)**
- Create: `mobile/package.json`
- Create: `mobile/vite.config.js`
- Create: `mobile/tailwind.config.js`
- Create: `mobile/postcss.config.js`
- Create: `mobile/index.html`
- Create: `mobile/src/main.jsx`
- Create: `mobile/src/index.css`
- Create: `mobile/src/App.jsx`
- Create: `mobile/src/api/client.js`
- Create: `mobile/src/api/auth.js`
- Create: `mobile/src/api/incidents.js`
- Create: `mobile/src/api/storage.js`
- Create: `mobile/src/context/AuthContext.jsx`
- Create: `mobile/src/screens/LoginScreen.jsx`
- Create: `mobile/src/screens/SignupScreen.jsx`
- Create: `mobile/src/screens/HomeScreen.jsx`
- Create: `mobile/src/screens/ReportScreen.jsx`
- Create: `mobile/.env`
- Create: `mobile/public/icons/icon-192.png` (any 192×192 PNG)
- Create: `mobile/public/icons/icon-512.png` (any 512×512 PNG)

---

## Task 1: Add mobile API routes to the server

**Files:**
- Create: `/opt/mejoracit/api/src/routes/mobile.js`
- Modify: `/opt/mejoracit/api/src/index.js`

- [ ] **Step 1: Create `/opt/mejoracit/api/src/routes/mobile.js` on the server**

Use VS Code Remote SSH (already connected to the server) or the paramiko Python script.  
Full file content:

```javascript
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const sharp = require('sharp');
const pool = require('../db');
const { uploadFile } = require('../services/minio');

const router = express.Router();
const VALID_TYPES = ['pothole', 'crime', 'garbage', 'accident', 'lighting', 'other', 'flood'];

function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try { req.user = jwt.verify(header.slice(7), process.env.JWT_SECRET); } catch {}
  }
  next();
}

// POST /api/mobile/auth/signup
router.post('/auth/signup', async (req, res) => {
  const { email, password, full_name } = req.body || {};
  if (!email || !password || !full_name)
    return res.status(400).json({ error: 'email, password y full_name son requeridos' });
  if (password.length < 8)
    return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' });
  try {
    const { rows: ex } = await pool.query('SELECT id FROM profiles WHERE email = $1', [email]);
    if (ex.length) return res.status(409).json({ error: 'Este correo ya está registrado' });
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      `INSERT INTO profiles (id, email, password_hash, full_name, role)
       VALUES (gen_random_uuid(), $1, $2, $3, 'user')
       RETURNING id, email, full_name, role`,
      [email, hash, full_name]
    );
    const user = rows[0];
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    res.status(201).json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/mobile/incidents
router.get('/incidents', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT id, tracking_id, type, severity, description,
             lat, lng, upvotes, downvotes, status, created_at, media_urls
      FROM incidents
      WHERE status != 'resolved' AND lat IS NOT NULL AND lng IS NOT NULL
      ORDER BY created_at DESC
      LIMIT 500
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/mobile/incidents
router.post('/incidents', optionalAuth, async (req, res) => {
  const { type, lat, lng, media_urls = [] } = req.body || {};
  if (!type || lat == null || lng == null)
    return res.status(400).json({ error: 'type, lat y lng son requeridos' });
  if (!VALID_TYPES.includes(type))
    return res.status(400).json({ error: `type debe ser uno de: ${VALID_TYPES.join(', ')}` });
  try {
    const tracking_id = `MC-${Math.floor(1000 + Math.random() * 9000)}`;
    const wkt = `POINT(${parseFloat(lng)} ${parseFloat(lat)})`;
    const { rows } = await pool.query(
      `INSERT INTO incidents
         (tracking_id, type, severity, description, status,
          location, lat, lng, media_urls, is_anonymous, user_id)
       VALUES ($1, $2, 'medium', $3, 'pending',
               ST_GeomFromText($4, 4326), $5, $6, $7, $8, $9)
       RETURNING id, tracking_id, type, severity, status,
                 lat, lng, upvotes, downvotes, created_at, media_urls`,
      [tracking_id, type, `Reporte de ${type} en Puebla`,
       wkt, lat, lng, media_urls, !req.user, req.user?.id ?? null]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/mobile/incidents/:id/vote
router.post('/incidents/:id/vote', async (req, res) => {
  const { vote_type } = req.body || {};
  if (!['up', 'down'].includes(vote_type))
    return res.status(400).json({ error: 'vote_type debe ser "up" o "down"' });
  const col = vote_type === 'up' ? 'upvotes' : 'downvotes';
  try {
    const { rows } = await pool.query(
      `UPDATE incidents SET ${col} = ${col} + 1
       WHERE id = $1 RETURNING id, upvotes, downvotes`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Incidente no encontrado' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/mobile/storage/upload
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.post('/storage/upload', optionalAuth, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No se recibió archivo' });
  try {
    let { buffer, originalname, mimetype } = req.file;
    if (mimetype.startsWith('image/')) {
      buffer = await sharp(buffer)
        .resize({ width: 1920, withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toBuffer();
      originalname = originalname.replace(/\.[^.]+$/, '') + '.jpg';
      mimetype = 'image/jpeg';
    }
    const url = await uploadFile(buffer, originalname, mimetype);
    res.json({ url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
```

- [ ] **Step 2: Register the route in `/opt/mejoracit/api/src/index.js`**

Add one line after the existing `app.use('/api/chat', ...)` line:

```javascript
app.use('/api/mobile', require('./routes/mobile'));
```

The block should look like:
```javascript
app.use('/api/auth',      require('./routes/auth'));
app.use('/api/incidents', require('./routes/incidents'));
app.use('/api/sse',       require('./routes/sse'));
app.use('/api/storage',   require('./routes/storage'));
app.use('/api/chat',      require('./routes/chat'));
app.use('/api/mobile',    require('./routes/mobile'));   // ← NEW
app.get('/api/health', (_req, res) => res.json({ ok: true }));
```

- [ ] **Step 3: Rebuild and restart the API container**

```bash
# SSH to server, then:
cd /opt/mejoracit
docker compose build api
docker compose up -d api
# Wait ~15s
docker logs mejoracit-api-1 --tail 5
```

Expected last line: `API running on :3001`

- [ ] **Step 4: Smoke-test all five endpoints**

```bash
BASE="https://104-129-131-121.us-tx-cloud-xip.com"

# 1. List incidents (public)
curl -s "$BASE/api/mobile/incidents" | python -m json.tool | head -20
# Expected: JSON array ([] is fine if DB is empty)

# 2. Signup
curl -s -X POST "$BASE/api/mobile/auth/signup" \
  -H "Content-Type: application/json" \
  -d '{"email":"citizen@test.com","password":"test1234","full_name":"Ciudadano Test"}' \
  | python -m json.tool
# Expected: { "token": "eyJ...", "user": { "role": "user", ... } }

# 3. Create incident (anonymous)
curl -s -X POST "$BASE/api/mobile/incidents" \
  -H "Content-Type: application/json" \
  -d '{"type":"pothole","lat":19.0413,"lng":-98.2062}' \
  | python -m json.tool
# Expected: { "id": "...", "tracking_id": "MC-XXXX", "type": "pothole", ... }

# 4. Vote (use the id from step 3)
INCIDENT_ID="<id-from-step-3>"
curl -s -X POST "$BASE/api/mobile/incidents/$INCIDENT_ID/vote" \
  -H "Content-Type: application/json" \
  -d '{"vote_type":"up"}' | python -m json.tool
# Expected: { "id": "...", "upvotes": 1, "downvotes": 0 }

# 5. Verify incident appears in list
curl -s "$BASE/api/mobile/incidents" | python -m json.tool | grep pothole
# Expected: "type": "pothole"
```

- [ ] **Step 5: Commit**

```bash
# In the local mejoraCIT-mobile repo — document the server-side change
git add -A
git commit -m "feat: add /api/mobile/* routes to server (signup, incidents, vote, upload)"
```

---

## Task 2: Initialize the mobile PWA project

**Files:**
- Create: `mobile/package.json`, `mobile/vite.config.js`, `mobile/tailwind.config.js`,
  `mobile/postcss.config.js`, `mobile/index.html`, `mobile/src/main.jsx`,
  `mobile/src/index.css`, `mobile/.env`

- [ ] **Step 1: Create `mobile/package.json`**

```json
{
  "name": "mejoracit-mobile-pwa",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "axios": "^1.7.9",
    "leaflet": "^1.9.4",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-leaflet": "^4.2.1",
    "react-router-dom": "^6.28.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.1",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.41",
    "tailwindcss": "^3.4.16",
    "vite": "^5.4.11",
    "vite-plugin-pwa": "^0.21.1"
  }
}
```

- [ ] **Step 2: Create `mobile/vite.config.js`**

```javascript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/app/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'MejoraCIT',
        short_name: 'MejoraCIT',
        description: 'Reporta incidentes y mejora tu ciudad',
        theme_color: '#FF6900',
        background_color: '#09090F',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/app/',
        scope: '/app/',
        icons: [
          { src: '/app/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/app/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
});
```

- [ ] **Step 3: Create `mobile/tailwind.config.js` and `mobile/postcss.config.js`**

`mobile/tailwind.config.js`:
```javascript
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: {} },
  plugins: [],
};
```

`mobile/postcss.config.js`:
```javascript
export default { plugins: { tailwindcss: {}, autoprefixer: {} } };
```

- [ ] **Step 4: Create `mobile/index.html`**

```html
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#FF6900" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <title>MejoraCIT</title>
    <link rel="icon" type="image/png" href="/app/icons/icon-192.png" />
    <link rel="apple-touch-icon" href="/app/icons/icon-192.png" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

- [ ] **Step 5: Create `mobile/src/index.css` and `mobile/src/main.jsx`**

`mobile/src/index.css`:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;

html, body, #root {
  height: 100%;
  margin: 0;
  padding: 0;
  background-color: #09090F;
}

.leaflet-container {
  height: 100%;
  width: 100%;
  background: #1a1a2e;
}
```

`mobile/src/main.jsx`:
```jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode><App /></React.StrictMode>
);
```

- [ ] **Step 6: Create `mobile/.env`**

```
VITE_API_BASE=https://104-129-131-121.us-tx-cloud-xip.com
```

- [ ] **Step 7: Create PWA icon placeholders**

```bash
mkdir -p mobile/public/icons
# Place any 192×192 PNG as mobile/public/icons/icon-192.png
# Place any 512×512 PNG as mobile/public/icons/icon-512.png
# These can be the same orange square image — design can be improved later.
# If you have ImageMagick: convert -size 192x192 xc:#FF6900 mobile/public/icons/icon-192.png
# If you have ImageMagick: convert -size 512x512 xc:#FF6900 mobile/public/icons/icon-512.png
```

- [ ] **Step 8: Install dependencies**

```bash
cd mobile
npm install
```

Expected: `node_modules/` created, no peer-dep errors.

- [ ] **Step 9: Verify Vite starts**

Create a temporary `mobile/src/App.jsx` to test the build:
```jsx
export default function App() {
  return <div className="min-h-screen bg-[#09090F] text-white flex items-center justify-center">MejoraCIT PWA</div>;
}
```

```bash
npm run dev
```

Expected: `Local: http://localhost:5173/app/` — open it, see white "MejoraCIT PWA" text on dark background.
Stop with Ctrl+C.

- [ ] **Step 10: Commit**

```bash
cd ..
git add mobile/
git commit -m "feat: init mobile PWA project (Vite + React + Tailwind + Leaflet)"
```

---

## Task 3: API client and AuthContext

**Files:**
- Create: `mobile/src/api/client.js`
- Create: `mobile/src/api/auth.js`
- Create: `mobile/src/api/incidents.js`
- Create: `mobile/src/api/storage.js`
- Create: `mobile/src/context/AuthContext.jsx`
- Create: `mobile/src/App.jsx` (replace placeholder)

- [ ] **Step 1: Create `mobile/src/api/client.js`**

```javascript
import axios from 'axios';

const BASE = import.meta.env.VITE_API_BASE ?? '';

const client = axios.create({ baseURL: `${BASE}/api/mobile` });

client.interceptors.request.use(cfg => {
  const token = localStorage.getItem('token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export default client;
```

- [ ] **Step 2: Create `mobile/src/api/auth.js`**

```javascript
import axios from 'axios';

const BASE = import.meta.env.VITE_API_BASE ?? '';

export const login = (email, password) =>
  axios.post(`${BASE}/api/auth/login`, { email, password }).then(r => r.data);

export const signup = (email, password, full_name) =>
  axios.post(`${BASE}/api/mobile/auth/signup`, { email, password, full_name }).then(r => r.data);
```

- [ ] **Step 3: Create `mobile/src/api/incidents.js`**

```javascript
import client from './client';

export const listIncidents  = ()           => client.get('/incidents').then(r => r.data);
export const createIncident = (data)       => client.post('/incidents', data).then(r => r.data);
export const voteIncident   = (id, type)   => client.post(`/incidents/${id}/vote`, { vote_type: type }).then(r => r.data);
```

- [ ] **Step 4: Create `mobile/src/api/storage.js`**

```javascript
import client from './client';

export const uploadPhoto = (file) => {
  const form = new FormData();
  form.append('file', file);
  return client.post('/storage/upload', form).then(r => r.data.url);
};
```

- [ ] **Step 5: Create `mobile/src/context/AuthContext.jsx`**

```jsx
import { createContext, useContext, useState } from 'react';
import { login as apiLogin, signup as apiSignup } from '../api/auth';

const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [user, setUser]   = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
  });

  const save = (t, u) => {
    localStorage.setItem('token', t);
    localStorage.setItem('user', JSON.stringify(u));
    setToken(t); setUser(u);
  };

  const login   = async (email, password)              => { const d = await apiLogin(email, password);              save(d.token, d.user); };
  const signup  = async (email, password, full_name)   => { const d = await apiSignup(email, password, full_name);  save(d.token, d.user); };
  const logout  = () => { localStorage.removeItem('token'); localStorage.removeItem('user'); setToken(null); setUser(null); };

  return <Ctx.Provider value={{ token, user, login, signup, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
```

- [ ] **Step 6: Replace `mobile/src/App.jsx` with the real router**

```jsx
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import LoginScreen   from './screens/LoginScreen';
import SignupScreen  from './screens/SignupScreen';
import HomeScreen    from './screens/HomeScreen';
import ReportScreen  from './screens/ReportScreen';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/app">
        <Routes>
          <Route path="/"       element={<HomeScreen />} />
          <Route path="/login"  element={<LoginScreen />} />
          <Route path="/signup" element={<SignupScreen />} />
          <Route path="/report" element={<ReportScreen />} />
          <Route path="*"       element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
```

- [ ] **Step 7: Create placeholder screens so App.jsx compiles**

`mobile/src/screens/LoginScreen.jsx`:
```jsx
export default function LoginScreen()  { return <div className="text-white p-8">Login</div>; }
```

`mobile/src/screens/SignupScreen.jsx`:
```jsx
export default function SignupScreen() { return <div className="text-white p-8">Signup</div>; }
```

`mobile/src/screens/HomeScreen.jsx`:
```jsx
export default function HomeScreen()   { return <div className="text-white p-8">Home</div>; }
```

`mobile/src/screens/ReportScreen.jsx`:
```jsx
export default function ReportScreen() { return <div className="text-white p-8">Report</div>; }
```

- [ ] **Step 8: Verify compilation**

```bash
cd mobile && npm run dev
```

Open `http://localhost:5173/app/login` — see "Login" on dark background.
Open `http://localhost:5173/app/` — see "Home". Stop with Ctrl+C.

- [ ] **Step 9: Commit**

```bash
cd ..
git add mobile/src/
git commit -m "feat: add API client, AuthContext, and router scaffold"
```

---

## Task 4: LoginScreen and SignupScreen

**Files:**
- Modify: `mobile/src/screens/LoginScreen.jsx`
- Modify: `mobile/src/screens/SignupScreen.jsx`

- [ ] **Step 1: Replace `mobile/src/screens/LoginScreen.jsx`**

```jsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginScreen() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  const handleLogin = async () => {
    if (!email || !password) { setError('Ingresa correo y contraseña.'); return; }
    setLoading(true); setError('');
    try { await login(email, password); navigate('/'); }
    catch { setError('Credenciales inválidas, intenta de nuevo.'); }
    finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-[#09090F] flex flex-col justify-center px-6 py-12">
      {/* Brand */}
      <div className="flex flex-col items-center mb-12">
        <div className="w-20 h-20 rounded-3xl bg-[#FF6900] flex items-center justify-center mb-5 shadow-[0_10px_40px_rgba(255,105,0,0.45)]">
          <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
          </svg>
        </div>
        <h1 className="text-4xl font-extrabold text-[#EDEDF0] tracking-tight">MejoraCIT</h1>
        <span className="mt-2 text-[10px] font-bold tracking-widest text-[#52526E] bg-[#1C1C28] border border-[#2C2C3C] px-3 py-1 rounded-full">PUEBLA · BETA</span>
        <p className="mt-3 text-sm text-[#666682]">Reporta incidentes y mejora tu ciudad</p>
      </div>

      {/* Form */}
      <div className="mb-8">
        <h2 className="text-xl font-bold text-[#EDEDF0] mb-6">Iniciar sesión</h2>
        {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

        <label className="block text-[10px] font-bold tracking-widest text-[#52526E] uppercase mb-2">Correo electrónico</label>
        <div className="flex items-center bg-[#111118] border border-[#222230] rounded-xl px-4 h-14 mb-4">
          <svg className="w-4 h-4 text-[#52526E] mr-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
          </svg>
          <input type="email" placeholder="tu@correo.com" value={email}
            onChange={e => setEmail(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleLogin()}
            autoCapitalize="none"
            className="flex-1 bg-transparent text-[#EDEDF0] text-base outline-none placeholder-[#3A3A50]" />
        </div>

        <label className="block text-[10px] font-bold tracking-widest text-[#52526E] uppercase mb-2">Contraseña</label>
        <div className="flex items-center bg-[#111118] border border-[#222230] rounded-xl px-4 h-14 mb-6">
          <svg className="w-4 h-4 text-[#52526E] mr-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
          <input type={showPass ? 'text' : 'password'} placeholder="Tu contraseña" value={password}
            onChange={e => setPassword(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleLogin()}
            className="flex-1 bg-transparent text-[#EDEDF0] text-base outline-none placeholder-[#3A3A50]" />
          <button onClick={() => setShowPass(v => !v)} type="button" className="p-1 text-[#52526E]">
            {showPass
              ? <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
              : <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            }
          </button>
        </div>

        <button onClick={handleLogin} disabled={loading} type="button"
          className="w-full h-14 bg-[#FF6900] rounded-xl font-bold text-white text-base flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(255,105,0,0.4)] active:scale-[0.98] transition-transform disabled:opacity-60">
          {loading
            ? <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            : <>Entrar <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"/></svg></>
          }
        </button>
        <button onClick={() => navigate('/signup')} type="button" className="w-full mt-5 text-center text-sm text-[#52526E]">
          ¿Sin cuenta? <span className="text-[#FF6900] font-bold">Regístrate</span>
        </button>
      </div>

      {/* Guest */}
      <div className="flex flex-col items-center">
        <div className="flex items-center w-full mb-4">
          <div className="flex-1 h-px bg-[#1A1A26]" />
          <span className="mx-3 text-[10px] font-semibold tracking-widest text-[#2E2E40] uppercase">acceso rápido</span>
          <div className="flex-1 h-px bg-[#1A1A26]" />
        </div>
        <button onClick={() => navigate('/')} type="button"
          className="flex items-center gap-2 border border-[#1E1E2C] rounded-xl px-6 py-3 text-[#666682] text-sm font-semibold">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="4"/><path d="M6 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/>
          </svg>
          Continuar como invitado
        </button>
        <p className="mt-2 text-xs text-[#3A3A50]">Sin cuenta · Reporta de forma anónima</p>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Replace `mobile/src/screens/SignupScreen.jsx`**

```jsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function SignupScreen() {
  const navigate = useNavigate();
  const { signup } = useAuth();
  const [fullName, setFullName]   = useState('');
  const [email, setEmail]         = useState('');
  const [password, setPassword]   = useState('');
  const [showPass, setShowPass]   = useState(false);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');

  const handleSignup = async () => {
    if (!fullName || !email || !password) { setError('Todos los campos son obligatorios.'); return; }
    if (password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return; }
    setLoading(true); setError('');
    try { await signup(email, password, fullName); navigate('/'); }
    catch (err) { setError(err.response?.data?.error ?? 'Error al registrar. Intenta de nuevo.'); }
    finally { setLoading(false); }
  };

  const iconUser = <svg className="w-4 h-4 text-[#52526E] mr-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/></svg>;
  const iconMail = <svg className="w-4 h-4 text-[#52526E] mr-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>;
  const iconLock = <svg className="w-4 h-4 text-[#52526E] mr-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>;

  return (
    <div className="min-h-screen bg-[#09090F] px-6 py-12">
      <h1 className="text-3xl font-extrabold text-[#EDEDF0] tracking-tight mb-2">Crea tu cuenta</h1>
      <p className="text-sm text-[#52526E] mb-9">Registra reportes y sigue el estado de tus folios</p>
      {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

      {/* Full name */}
      <label className="block text-[10px] font-bold tracking-widest text-[#52526E] uppercase mb-2">Nombre completo</label>
      <div className="flex items-center bg-[#111118] border border-[#222230] rounded-xl px-4 h-14 mb-4">
        {iconUser}
        <input type="text" placeholder="Tu nombre" value={fullName} onChange={e => setFullName(e.target.value)}
          className="flex-1 bg-transparent text-[#EDEDF0] text-base outline-none placeholder-[#3A3A50]" />
      </div>

      {/* Email */}
      <label className="block text-[10px] font-bold tracking-widest text-[#52526E] uppercase mb-2">Correo electrónico</label>
      <div className="flex items-center bg-[#111118] border border-[#222230] rounded-xl px-4 h-14 mb-4">
        {iconMail}
        <input type="email" placeholder="tu@correo.com" value={email} onChange={e => setEmail(e.target.value)}
          autoCapitalize="none"
          className="flex-1 bg-transparent text-[#EDEDF0] text-base outline-none placeholder-[#3A3A50]" />
      </div>

      {/* Password */}
      <label className="block text-[10px] font-bold tracking-widest text-[#52526E] uppercase mb-2">Contraseña</label>
      <div className="flex items-center bg-[#111118] border border-[#222230] rounded-xl px-4 h-14 mb-8">
        {iconLock}
        <input type={showPass ? 'text' : 'password'} placeholder="Mínimo 8 caracteres" value={password}
          onChange={e => setPassword(e.target.value)}
          className="flex-1 bg-transparent text-[#EDEDF0] text-base outline-none placeholder-[#3A3A50]" />
        <button onClick={() => setShowPass(v => !v)} type="button" className="p-1 text-[#52526E]">
          {showPass
            ? <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
            : <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          }
        </button>
      </div>

      <button onClick={handleSignup} disabled={loading} type="button"
        className="w-full h-14 bg-[#FF6900] rounded-xl font-bold text-white text-base flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(255,105,0,0.4)] active:scale-[0.98] transition-transform disabled:opacity-60">
        {loading
          ? <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          : <>Crear cuenta <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg></>
        }
      </button>
      <button onClick={() => navigate('/login')} type="button" className="w-full mt-6 text-center text-sm text-[#52526E]">
        ¿Ya tienes cuenta? <span className="text-[#FF6900] font-bold">Inicia sesión</span>
      </button>
    </div>
  );
}
```

- [ ] **Step 3: Test login + signup in browser**

```bash
cd mobile && npm run dev
```

- Open `http://localhost:5173/app/login`
- Click "Regístrate" → verify SignupScreen renders
- Create a new account with a real email → should navigate to HomeScreen placeholder
- Go back to `/login`, log in with those credentials → should navigate to HomeScreen

- [ ] **Step 4: Commit**

```bash
cd ..
git add mobile/src/screens/LoginScreen.jsx mobile/src/screens/SignupScreen.jsx
git commit -m "feat: implement LoginScreen and SignupScreen"
```

---

## Task 5: HomeScreen — map, markers, detail card

**Files:**
- Modify: `mobile/src/screens/HomeScreen.jsx`

- [ ] **Step 1: Replace `mobile/src/screens/HomeScreen.jsx`**

```jsx
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { listIncidents, voteIncident } from '../api/incidents';
import { useAuth } from '../context/AuthContext';

const CAT = {
  pothole:  { name: 'Bache',      color: '#EF4444' },
  crime:    { name: 'Policía',    color: '#3B82F6' },
  garbage:  { name: 'Basura',     color: '#6B7280' },
  accident: { name: 'Accidente',  color: '#F59E0B' },
  lighting: { name: 'Luminaria',  color: '#EAB308' },
  other:    { name: 'Otro',       color: '#8B5CF6' },
  flood:    { name: 'Inundación', color: '#60A5FA' },
};

const SEV = {
  low:      { label: 'Bajo',    color: '#22C55E' },
  medium:   { label: 'Medio',   color: '#F59E0B' },
  high:     { label: 'Alto',    color: '#EF4444' },
  critical: { label: 'Crítico', color: '#8B5CF6' },
};

const makeIcon = (color) => L.divIcon({
  html: `<div style="width:32px;height:32px;border-radius:50%;background:${color};border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.5)"></div>`,
  className: '',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

function MapClickHandler({ onMapClick }) {
  useMapEvents({ click: onMapClick });
  return null;
}

export default function HomeScreen() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [incidents, setIncidents]   = useState([]);
  const [selected, setSelected]     = useState(null);
  const [userPos, setUserPos]       = useState(null);
  const [mapRef, setMapRef]         = useState(null);
  const [votedIds, setVotedIds]     = useState(() => {
    try { return JSON.parse(localStorage.getItem('votedIds') || '[]'); } catch { return []; }
  });

  useEffect(() => {
    listIncidents().then(setIncidents).catch(console.error);
    navigator.geolocation?.getCurrentPosition(pos => {
      const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setUserPos(c);
      mapRef?.flyTo([c.lat, c.lng], 15, { duration: 1 });
    });
  }, [mapRef]);

  const flyToUser = () => {
    navigator.geolocation?.getCurrentPosition(pos => {
      mapRef?.flyTo([pos.coords.latitude, pos.coords.longitude], 15, { duration: 1 });
    });
  };

  const handleVote = async (id, type) => {
    if (votedIds.includes(id)) { alert('Ya participaste en este reporte.'); return; }
    try {
      const updated = await voteIncident(id, type);
      const next = [...votedIds, id];
      setVotedIds(next);
      localStorage.setItem('votedIds', JSON.stringify(next));
      setIncidents(prev => prev.map(i => i.id === id ? { ...i, ...updated } : i));
      setSelected(prev => prev?.id === id ? { ...prev, ...updated } : prev);
    } catch { alert('No se pudo registrar el voto.'); }
  };

  const sel      = selected;
  const cat      = sel ? (CAT[sel.type]      || CAT.other)   : null;
  const sev      = sel ? (SEV[sel.severity]  || SEV.medium)  : null;
  const hasVoted = sel ? votedIds.includes(sel.id)           : false;

  return (
    <div className="relative w-full h-screen bg-[#09090F]">
      <MapContainer
        center={[19.0413, -98.2062]}
        zoom={13}
        style={{ height: '100%', width: '100%' }}
        zoomControl={false}
        ref={setMapRef}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapClickHandler onMapClick={() => setSelected(null)} />
        {incidents.map(inc => (
          <Marker
            key={inc.id}
            position={[inc.lat, inc.lng]}
            icon={makeIcon((CAT[inc.type] || CAT.other).color)}
            eventHandlers={{ click: (e) => { e.originalEvent.stopPropagation(); setSelected(inc); } }}
          />
        ))}
      </MapContainer>

      {/* FAB + */}
      <button
        onClick={() => navigate('/report', { state: { lat: userPos?.lat ?? 19.04, lng: userPos?.lng ?? -98.2 } })}
        className={`absolute right-4 z-[1000] w-16 h-16 rounded-full bg-[#FF6900] flex items-center justify-center shadow-[0_8px_24px_rgba(255,105,0,0.55)] active:scale-95 transition-transform ${sel ? 'bottom-72' : 'bottom-10'}`}
      >
        <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15"/>
        </svg>
      </button>

      {/* Locate button */}
      <button onClick={flyToUser}
        className={`absolute right-5 z-[1000] w-11 h-11 rounded-full bg-[#0E0E16] border border-[#1E1E2C] flex items-center justify-center shadow-md ${sel ? 'bottom-[22rem]' : 'bottom-[7rem]'}`}
      >
        <svg className="w-5 h-5 text-[#FF6900]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>
        </svg>
      </button>

      {/* Auth button */}
      <div className="absolute top-4 right-4 z-[1000]">
        {user
          ? <button onClick={logout} className="bg-[#0E0E16] border border-[#1E1E2C] text-[#52526E] text-xs font-semibold px-3 py-2 rounded-xl">Cerrar sesión</button>
          : <button onClick={() => navigate('/login')} className="bg-[#FF6900] text-white text-xs font-bold px-4 py-2 rounded-xl shadow-[0_4px_12px_rgba(255,105,0,0.4)]">Ingresar</button>
        }
      </div>

      {/* Incident detail card */}
      {sel && cat && (
        <div className="absolute bottom-6 left-3 right-3 z-[1000] bg-[#0E0E16] border border-[#1E1E2C] rounded-3xl p-4 shadow-[0_-8px_40px_rgba(0,0,0,0.6)]">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold" style={{ backgroundColor: cat.color + '20', color: cat.color }}>{cat.name}</span>
              {sev && <span className="px-2 py-1 rounded-lg text-[10px] font-bold" style={{ backgroundColor: sev.color + '20', color: sev.color }}>{sev.label}</span>}
            </div>
            <button onClick={() => setSelected(null)} className="w-7 h-7 rounded-lg bg-[#1A1A26] flex items-center justify-center text-[#52526E]">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" d="M6 18 18 6M6 6l12 12"/></svg>
            </button>
          </div>
          <p className="text-[#8888A0] text-sm leading-5 mb-3 line-clamp-2">{sel.description}</p>
          <div className="h-px bg-[#1A1A26] mb-3" />
          <div className="flex gap-2">
            {[
              { type: 'up',   label: 'Sigue',  count: sel.upvotes   ?? 0, color: '#22C55E' },
              { type: 'down', label: 'Ya no',  count: sel.downvotes ?? 0, color: '#EF4444' },
            ].map(v => (
              <button key={v.type} onClick={() => handleVote(sel.id, v.type)} disabled={hasVoted}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-bold disabled:opacity-40"
                style={{ borderColor: v.color + '30', backgroundColor: v.color + '0E', color: hasVoted ? '#3A3A50' : v.color }}>
                {v.type === 'up'
                  ? <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>
                  : <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z"/><path d="M17 2h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/></svg>
                }
                {v.label} · {v.count}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Test HomeScreen**

```bash
cd mobile && npm run dev
```

- Open `http://localhost:5173/app/` — map renders over Puebla
- Any incidents inserted during Task 1 testing should appear as colored dots
- Click a marker → detail card appears with vote buttons
- Click map background → card closes
- "Ingresar" button top-right navigates to login

- [ ] **Step 3: Commit**

```bash
cd ..
git add mobile/src/screens/HomeScreen.jsx
git commit -m "feat: implement HomeScreen with Leaflet map, markers, and vote card"
```

---

## Task 6: ReportScreen — category picker, photo, submit

**Files:**
- Modify: `mobile/src/screens/ReportScreen.jsx`

- [ ] **Step 1: Replace `mobile/src/screens/ReportScreen.jsx`**

```jsx
import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createIncident } from '../api/incidents';
import { uploadPhoto } from '../api/storage';

const CATEGORIES = [
  { id: 'pothole',  name: 'Bache',      color: '#EF4444', desc: 'Daño en vialidad o acera',       icon: '⚠️' },
  { id: 'crime',    name: 'Policía',    color: '#3B82F6', desc: 'Situación de seguridad pública',  icon: '🛡️' },
  { id: 'garbage',  name: 'Basura',     color: '#6B7280', desc: 'Residuos en vía pública',         icon: '🗑️' },
  { id: 'accident', name: 'Accidente',  color: '#F59E0B', desc: 'Accidente de tráfico',            icon: '🚨' },
  { id: 'lighting', name: 'Luminaria',  color: '#EAB308', desc: 'Falla de alumbrado público',      icon: '⚡' },
];

export default function ReportScreen() {
  const navigate         = useNavigate();
  const { state }        = useLocation();
  const lat              = state?.lat ?? 19.0413;
  const lng              = state?.lng ?? -98.2062;
  const [step, setStep]           = useState(1);
  const [category, setCategory]   = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPreview]= useState(null);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async () => {
    setLoading(true); setError('');
    try {
      let media_urls = [];
      if (photoFile) media_urls = [await uploadPhoto(photoFile)];
      await createIncident({ type: category.id, lat, lng, media_urls });
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error ?? 'Error al enviar. Intenta de nuevo.');
      setLoading(false);
    }
  };

  if (loading) return (
    <div className="min-h-screen bg-[#09090F] flex flex-col items-center justify-center gap-4">
      <span className="w-10 h-10 border-4 border-[#FF6900] border-t-transparent rounded-full animate-spin" />
      <p className="text-[#52526E] text-sm">Enviando reporte...</p>
    </div>
  );

  const BackBtn = ({ label, onClick }) => (
    <button onClick={onClick} type="button" className="flex items-center gap-2 text-[#52526E] text-sm mb-6">
      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6"/></svg>
      {label}
    </button>
  );

  /* ── Step 1: Category selector ── */
  if (step === 1) return (
    <div className="min-h-screen bg-[#09090F] px-4 pt-7 pb-10">
      <BackBtn label="Volver" onClick={() => navigate('/')} />
      <h1 className="text-2xl font-extrabold text-[#EDEDF0] tracking-tight mb-1">¿Qué está pasando?</h1>
      <p className="text-sm text-[#52526E] mb-6">Selecciona el tipo de incidente</p>
      {CATEGORIES.map(cat => (
        <button key={cat.id} onClick={() => { setCategory(cat); setStep(2); }} type="button"
          className="w-full flex items-center gap-4 bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4 mb-3 active:scale-[0.98] transition-transform text-left">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0" style={{ backgroundColor: cat.color + '18' }}>
            {cat.icon}
          </div>
          <div className="flex-1">
            <p className="text-[#EDEDF0] font-bold text-base">{cat.name}</p>
            <p className="text-[#52526E] text-xs mt-0.5">{cat.desc}</p>
          </div>
          <svg className="w-4 h-4 text-[#2E2E40]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 18l6-6-6-6"/></svg>
        </button>
      ))}
    </div>
  );

  /* ── Step 2: Confirm + photo ── */
  return (
    <div className="min-h-screen bg-[#09090F] px-4 pt-7 pb-10 overflow-y-auto">
      <BackBtn label="Cambiar categoría" onClick={() => { setStep(1); setPhotoFile(null); setPreview(null); }} />

      {/* Selected category card */}
      <div className="flex items-center gap-4 bg-[#0E0E16] border rounded-2xl p-4 mb-4 overflow-hidden relative"
        style={{ borderColor: category.color + '40' }}>
        <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl" style={{ backgroundColor: category.color }} />
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl shrink-0" style={{ backgroundColor: category.color + '18' }}>
          {category.icon}
        </div>
        <div>
          <p className="text-[#EDEDF0] font-extrabold text-lg">{category.name}</p>
          <p className="text-[#52526E] text-xs">{category.desc}</p>
        </div>
      </div>

      {/* Location */}
      <div className="flex items-center gap-2 mb-5">
        <svg className="w-3.5 h-3.5 text-[#52526E]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
        </svg>
        <span className="text-[#3A3A50] text-xs">Coordenadas registradas · Puebla</span>
      </div>

      {/* Photo */}
      <p className="text-[10px] font-bold tracking-widest text-[#3A3A50] uppercase mb-3">Fotografía</p>
      {photoPreview ? (
        <>
          <img src={photoPreview} alt="preview" className="w-full h-52 object-cover rounded-2xl mb-3" />
          <label className="flex items-center justify-center gap-2 text-[#52526E] text-sm font-semibold py-2 cursor-pointer mb-4">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"/></svg>
            Cambiar foto
            <input type="file" accept="image/*" capture="environment" onChange={handlePhotoChange} className="hidden" />
          </label>
        </>
      ) : (
        <label className="w-full border border-dashed border-[#1E1E2C] rounded-2xl bg-[#0E0E16] flex flex-col items-center py-10 mb-4 cursor-pointer">
          <svg className="w-8 h-8 text-[#3A3A50] mb-3" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z" />
          </svg>
          <p className="text-[#3A3A50] font-bold text-sm">Agregar foto</p>
          <p className="text-[#2A2A38] text-xs mt-1">Opcional · Cámara o galería</p>
          <input type="file" accept="image/*" capture="environment" onChange={handlePhotoChange} className="hidden" />
        </label>
      )}

      {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

      <button onClick={handleSubmit} type="button"
        className="w-full h-14 bg-[#FF6900] rounded-2xl flex items-center justify-center gap-2 font-bold text-white text-base shadow-[0_6px_24px_rgba(255,105,0,0.4)] active:scale-[0.98] transition-transform">
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path d="M22 2 11 13"/><path d="M22 2 15 22 11 13 2 9l20-7z"/>
        </svg>
        Enviar reporte
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Test full report flow**

```bash
cd mobile && npm run dev
```

- Open `http://localhost:5173/app/` → click FAB "+"
- Select "Bache" → verify step 2 shows the confirmation card
- Tap photo area → select any image from disk → preview appears
- Click "Enviar reporte" → loading spinner → redirects to HomeScreen
- Verify the new pothole marker appears on the map

- [ ] **Step 3: Commit**

```bash
cd ..
git add mobile/src/screens/ReportScreen.jsx
git commit -m "feat: implement ReportScreen with category picker and photo upload"
```

---

## Task 7: Build and deploy to server

**Files:**
- Modify: `/opt/mejoracit/nginx/nginx.conf`
- Modify: `/opt/mejoracit/docker-compose.yml`

- [ ] **Step 1: Build the PWA locally**

```bash
cd mobile
npm run build
ls dist/
```

Expected output includes: `index.html`, `assets/`, `icons/`, `sw.js`, `manifest.webmanifest`

- [ ] **Step 2: Copy build to server**

Run this Python script from the `mobile/` directory:

```python
# save as deploy.py and run: python deploy.py
import paramiko
from pathlib import Path

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

stdin, stdout, stderr = client.exec_command('rm -rf /opt/mejoracit/dist-mobile && mkdir -p /opt/mejoracit/dist-mobile')
stdout.read()

sftp = client.open_sftp()
dist = Path('dist')
for f in sorted(dist.rglob('*')):
    if f.is_file():
        rel    = f.relative_to(dist)
        remote = f'/opt/mejoracit/dist-mobile/{rel}'
        rdir   = remote.rsplit('/', 1)[0]
        stdin2, stdout2, _ = client.exec_command(f'mkdir -p "{rdir}"')
        stdout2.read()
        sftp.put(str(f), remote)
        print(f'  {rel}')
sftp.close()
client.close()
print('Deploy complete.')
```

```bash
python deploy.py
```

Expected: lists all files uploaded, then "Deploy complete."

- [ ] **Step 3: Update nginx.conf on the server**

In `/opt/mejoracit/nginx/nginx.conf`, inside the `server { listen 443 ssl; ... }` block, add two location blocks **before** `location / {`:

```nginx
    location /app/ {
        alias /usr/share/nginx/html-mobile/;
        try_files $uri $uri/ /app/index.html;
        add_header Cache-Control "no-cache" always;
    }

    location ~* ^/app/assets/ {
        alias /usr/share/nginx/html-mobile/assets/;
        expires 1y;
        add_header Cache-Control "public, immutable" always;
    }
```

- [ ] **Step 4: Update docker-compose.yml on the server**

In `/opt/mejoracit/docker-compose.yml`, add the `dist-mobile` volume to the `nginx` service:

```yaml
  nginx:
    image: nginx:alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./dist:/usr/share/nginx/html:ro
      - ./dist-mobile:/usr/share/nginx/html-mobile:ro
      - ./nginx/nginx.conf:/etc/nginx/conf.d/default.conf:ro
      - /etc/letsencrypt:/etc/letsencrypt:ro
    depends_on: [api]
    restart: always
```

- [ ] **Step 5: Restart nginx**

```bash
# SSH to server:
cd /opt/mejoracit
docker compose up -d --force-recreate nginx
sleep 3
docker logs mejoracit-nginx-1 --tail 5
```

Expected: no error lines. If you see `nginx: [emerg]`, fix the config syntax and repeat.

- [ ] **Step 6: Verify live PWA**

Open in mobile browser:
```
https://104-129-131-121.us-tx-cloud-xip.com/app/
```

Verify:
- Login screen loads with dark theme and orange logo
- Can create account, log in, browse as guest
- Map renders centered on Puebla
- Markers visible for existing incidents
- FAB "+" → ReportScreen works end-to-end
- On Android Chrome: browser menu shows "Add to Home Screen"

- [ ] **Step 7: Commit**

```bash
cd ..
git add mobile/
git commit -m "feat: deploy MejoraCIT mobile PWA to /app/ on server"
```

---

## Task 8: Archive the React Native project

**Files:**
- Modify: `mejoraCIT-mobile/package.json`

- [ ] **Step 1: Remove @supabase/supabase-js from root package.json**

In `mejoraCIT-mobile/package.json`, remove the `"@supabase/supabase-js"` line from `dependencies`.
The app migrated to `mobile/` and no longer uses Supabase.

- [ ] **Step 2: Final commit**

```bash
git add package.json
git commit -m "chore: remove @supabase/supabase-js — migrated to mobile/ PWA"
```

---

## Summary

After completing all 8 tasks:

| What | Where |
|---|---|
| Admin web | `https://104-129-131-121.us-tx-cloud-xip.com/` |
| Mobile PWA | `https://104-129-131-121.us-tx-cloud-xip.com/app/` |
| API (admin)  | `/api/incidents`, `/api/auth`, `/api/storage` — admin JWT only |
| API (mobile) | `/api/mobile/*` — public + optional JWT |
| DB | PostgreSQL 15, `incidents` + `profiles` tables (shared) |
| Storage | MinIO, `incidents-media` bucket |
