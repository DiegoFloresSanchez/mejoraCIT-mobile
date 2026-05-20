# PWA Wave 2 — Loop Closers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Web Push notifications (citizen receives alert when admin resolves their report) and a first-visit onboarding overlay (3 slides explaining the app).

**Architecture:** Push notifications require a minimal service worker in `mobile/public/sw.js`, a new `push_subscriptions` table in Postgres, a new server route, and a trigger in the existing admin status-update handler. The `usePushNotifications` hook registers the subscription after login. The OnboardingOverlay is a self-contained component mounted in HomeScreen, controlled by a `localStorage` flag. Each task ends with `cd mobile && npm run build && python deploy.py`.

**Tech Stack:** React 18 + Vite, Web Push API (browser), `web-push` npm package (server), paramiko deploy.py

**Important:** This plan requires SSH access to the server at `104.129.131.121`. The server runs docker compose in `/opt/mejoracit/`. The API source is at `/opt/mejoracit/api/src/`. Use the Python SSH pattern below for all server-side steps:

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')
_, o, _ = c.exec_command('YOUR COMMAND HERE')
print(o.read().decode())
c.close()
```

---

## File Map

| Action | File | Change |
|--------|------|--------|
| Create | `mobile/public/sw.js` | Minimal service worker — push handler only |
| Create | `mobile/src/hooks/usePushNotifications.js` | Subscribe to Web Push after login |
| Modify | `mobile/src/screens/HomeScreen.jsx` | Register SW + call subscribeToPush on login |
| Modify | `mobile/.env` | Add VITE_VAPID_PUBLIC_KEY |
| Create | `mobile/src/components/OnboardingOverlay.jsx` | 3-slide first-visit tutorial |
| Modify | `mobile/src/screens/HomeScreen.jsx` | Mount OnboardingOverlay |
| Server | `/opt/mejoracit/api/src/routes/mobile.js` | Add POST /push-subscriptions route |
| Server | `/opt/mejoracit/api/src/routes/admin.js` | Add push trigger on status → resolved |
| Server | Postgres | New table `push_subscriptions` |
| Server | `/opt/mejoracit/api/.env` | Add VAPID keys |
| Server | `package.json` | Add `web-push` dependency |

---

## Task 4: Web Push Notifications

**Files:**
- Create: `mobile/public/sw.js`
- Create: `mobile/src/hooks/usePushNotifications.js`
- Modify: `mobile/src/screens/HomeScreen.jsx`
- Modify: `mobile/.env`
- Server: new table, new route, trigger in admin handler

### Server steps first

- [ ] **Step 1: Install web-push on server and generate VAPID keys**

Run via Python SSH:

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

# Install web-push inside container
_, o, _ = c.exec_command('docker exec mejoracit-api-1 npm install web-push --save 2>&1 | tail -5')
print('npm install:', o.read().decode())

# Generate VAPID keys
_, o2, _ = c.exec_command('docker exec mejoracit-api-1 npx web-push generate-vapid-keys --json 2>&1')
keys = o2.read().decode().strip()
print('VAPID keys:', keys)
c.close()
```

**Copy the output** — you will need the `publicKey` and `privateKey` values in the next steps.

Note: `npm install --save` inside the container is ephemeral. The real fix is to add `web-push` to the source `package.json` and rebuild. Do that next.

- [ ] **Step 2: Add web-push to server package.json and rebuild**

On your local machine, locate the server package.json. It is NOT in this git repo — it's only on the server at `/opt/mejoracit/api/package.json`. Read it, add `web-push`, write it back, rebuild.

Run via Python SSH:

```python
import paramiko, json
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

# Read package.json
_, o, _ = c.exec_command('cat /opt/mejoracit/api/package.json')
pkg = json.loads(o.read().decode())

# Add web-push
pkg['dependencies']['web-push'] = '^3.6.7'

# Write back
sftp = c.open_sftp()
with sftp.open('/opt/mejoracit/api/package.json', 'w') as f:
    f.write(json.dumps(pkg, indent=2))
sftp.close()
print('package.json updated')

# Rebuild
_, o2, _ = c.exec_command('cd /opt/mejoracit && docker compose build api 2>&1 && docker compose up -d api 2>&1', timeout=300)
print(o2.read().decode()[-2000:])
c.close()
```

- [ ] **Step 3: Add VAPID keys to server .env**

Replace `PUBLIC_KEY`, `PRIVATE_KEY` with the values from Step 1 output:

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

# Read current .env
_, o, _ = c.exec_command('cat /opt/mejoracit/api/.env')
env = o.read().decode()

# Append VAPID lines if not already there
additions = """
VAPID_PUBLIC_KEY=PASTE_YOUR_PUBLIC_KEY_HERE
VAPID_PRIVATE_KEY=PASTE_YOUR_PRIVATE_KEY_HERE
VAPID_EMAIL=mailto:admin@mejoracit.puebla.gob.mx
"""
if 'VAPID_PUBLIC_KEY' not in env:
    env += additions

sftp = c.open_sftp()
with sftp.open('/opt/mejoracit/api/.env', 'w') as f:
    f.write(env)
sftp.close()
print('Done. Restarting...')

_, o2, _ = c.exec_command('cd /opt/mejoracit && docker compose up -d api 2>&1', timeout=60)
print(o2.read().decode())
c.close()
```

- [ ] **Step 4: Create push_subscriptions table**

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

sql = """
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subscription JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id)
);
"""
_, o, _ = c.exec_command(f"docker exec mejoracit-db-1 psql -U postgres -d mejoracit -c \"{sql.strip()}\" 2>&1")
print(o.read().decode())
c.close()
```

Expected output: `CREATE TABLE` or `NOTICE: relation already exists`.

- [ ] **Step 5: Add POST /push-subscriptions route to mobile.js**

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

_, o, _ = c.exec_command('cat /opt/mejoracit/api/src/routes/mobile.js')
content = o.read().decode()

new_route = """
// POST /api/mobile/push-subscriptions
router.post('/push-subscriptions', async (req, res) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'No autenticado' });
  let user;
  try {
    const jwt = require('jsonwebtoken');
    user = jwt.verify(header.slice(7), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Token inválido' });
  }
  const { subscription } = req.body;
  if (!subscription?.endpoint) return res.status(400).json({ error: 'Suscripción inválida' });
  try {
    await pool.query(
      `INSERT INTO push_subscriptions (user_id, subscription)
       VALUES ($1, $2)
       ON CONFLICT (user_id) DO UPDATE SET subscription = $2`,
      [user.id, JSON.stringify(subscription)]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('[push-sub]', err.message);
    res.status(500).json({ error: 'Error guardando suscripción' });
  }
});

"""

# Insert before module.exports
content = content.replace('module.exports = router;', new_route + 'module.exports = router;')

sftp = c.open_sftp()
with sftp.open('/opt/mejoracit/api/src/routes/mobile.js', 'w') as f:
    f.write(content)
sftp.close()
print('Route added.')

# Rebuild
_, o2, _ = c.exec_command('cd /opt/mejoracit && docker compose build api 2>&1 && docker compose up -d api 2>&1', timeout=300)
print(o2.read().decode()[-1500:])
c.close()
```

- [ ] **Step 6: Add push trigger to admin status-update handler**

First, find the admin route that updates incident status. Inspect the admin routes:

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')
_, o, _ = c.exec_command('ls /opt/mejoracit/api/src/routes/ && grep -n "status" /opt/mejoracit/api/src/routes/admin.js | head -20')
print(o.read().decode())
c.close()
```

Read the admin handler, then add the push trigger. The push trigger goes inside the handler that updates `status`, after the DB update succeeds and only when `status === 'resolved'`:

```js
// Push notification trigger — add AFTER the successful DB update
if (req.body.status === 'resolved') {
  try {
    const webpush = require('web-push');
    webpush.setVapidDetails(
      process.env.VAPID_EMAIL,
      process.env.VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY
    );
    const { rows: [inc] } = await pool.query(
      'SELECT user_id, tracking_id FROM incidents WHERE id = $1',
      [req.params.id]
    );
    if (inc?.user_id) {
      const { rows: [sub] } = await pool.query(
        'SELECT subscription FROM push_subscriptions WHERE user_id = $1',
        [inc.user_id]
      );
      if (sub) {
        await webpush.sendNotification(
          sub.subscription,
          JSON.stringify({
            title: 'MejoraCIT',
            body: `Tu reporte ${inc.tracking_id} fue resuelto ✓`,
            url: '/app/my-reports',
          })
        ).catch(err => console.error('[push send]', err.message));
      }
    }
  } catch (pushErr) {
    console.error('[push trigger]', pushErr.message);
  }
}
```

Use Python SSH to read the admin.js, locate the correct handler, inject the code block, write back, and rebuild.

- [ ] **Step 7: Verify push route is live**

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')
import time; time.sleep(4)
_, o, _ = c.exec_command('curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/api/mobile/push-subscriptions -X POST -H "Content-Type: application/json" -d "{}"')
print('Status (expect 401):', o.read().decode())
c.close()
```

Expected: `401` (no auth token). That confirms the route exists.

### Frontend steps

- [ ] **Step 8: Add VAPID public key to mobile/.env**

In `mobile/.env` (create it if it doesn't exist, next to `mobile/package.json`), add:

```
VITE_VAPID_PUBLIC_KEY=PASTE_YOUR_PUBLIC_KEY_HERE
```

Use the same `publicKey` value from Step 1. This key is safe to expose publicly.

- [ ] **Step 9: Create minimal service worker**

Create `mobile/public/sw.js`:

```js
self.addEventListener('push', (event) => {
  const data = event.data?.json() ?? { title: 'MejoraCIT', body: 'Novedad en tu reporte' };
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/app/icon-192.png',
      badge: '/app/icon-192.png',
      data: { url: data.url ?? '/app/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(wins => {
      const target = event.notification.data?.url ?? '/app/';
      const existing = wins.find(w => w.url.includes('/app/'));
      if (existing) { existing.focus(); existing.navigate(target); return; }
      return clients.openWindow(target);
    })
  );
});
```

Note: `mobile/public/` is copied as-is to the build output. Since Vite config sets `base: '/app/'`, the SW will be served at `/app/sw.js` and must be registered with that path.

- [ ] **Step 10: Create usePushNotifications hook**

Create `mobile/src/hooks/usePushNotifications.js`:

```js
import client from '../api/client';

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

export async function subscribeToPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !VAPID_PUBLIC_KEY) return;

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return;

  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub = existing ?? await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });

  await client.post('/push-subscriptions', { subscription: sub.toJSON() });
}
```

- [ ] **Step 11: Register SW and call subscribeToPush in HomeScreen**

In `mobile/src/screens/HomeScreen.jsx`, add import at the top:

```jsx
import { subscribeToPush } from '../hooks/usePushNotifications';
```

After the SSE `useEffect` (after line 127), add:

```jsx
  useEffect(() => {
    if (!user) return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/app/sw.js').catch(console.error);
    }
    subscribeToPush().catch(console.error);
  }, [user]);
```

- [ ] **Step 12: Verify push flow end-to-end**

```bash
cd mobile && npm run build && python deploy.py
```

1. Open the deployed app at `https://104-129-131-121.us-tx-cloud-xip.com/app/`
2. Log in as a registered user
3. Browser shows notification permission prompt → Allow
4. Check server push_subscriptions table:

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')
_, o, _ = c.exec_command("docker exec mejoracit-db-1 psql -U postgres -d mejoracit -c 'SELECT user_id, created_at FROM push_subscriptions;'")
print(o.read().decode())
c.close()
```

Expected: one row with the logged-in user's ID.

5. In the admin panel, find any report owned by that user, change status to "Resuelto"
6. Within a few seconds, a browser push notification should appear: "Tu reporte MC-XXXX fue resuelto ✓"
7. Tap notification → app opens at `/app/my-reports`

- [ ] **Step 13: Commit**

```bash
git add mobile/public/sw.js mobile/src/hooks/usePushNotifications.js mobile/src/screens/HomeScreen.jsx mobile/.env
git commit -m "feat(pwa): Web Push notifications when report is resolved"
```

---

## Task 5: First-Visit Onboarding Overlay

**Files:**
- Create: `mobile/src/components/OnboardingOverlay.jsx`
- Modify: `mobile/src/screens/HomeScreen.jsx`

- [ ] **Step 1: Create OnboardingOverlay component**

Create `mobile/src/components/OnboardingOverlay.jsx`:

```jsx
import { useState } from 'react';

const SLIDES = [
  {
    icon: (
      <svg className="w-14 h-14 text-[#FF6900]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z"/>
      </svg>
    ),
    title: 'Explora reportes',
    desc: 'Toca cualquier marcador en el mapa para ver los detalles del reporte ciudadano.',
  },
  {
    icon: (
      <svg className="w-14 h-14 text-[#FF6900]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v6m3-3H9m12 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"/>
      </svg>
    ),
    title: 'Reporta un problema',
    desc: 'Toca el botón naranja + para reportar un bache, basura, accidente u otro problema en tu zona.',
  },
  {
    icon: (
      <svg className="w-14 h-14 text-[#FF6900]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.633 10.25c.806 0 1.533-.446 2.031-1.08a9.041 9.041 0 0 1 2.861-2.4c.723-.384 1.35-.956 1.653-1.715a4.498 4.498 0 0 0 .322-1.672V2.75a.75.75 0 0 1 .75-.75 2.25 2.25 0 0 1 2.25 2.25c0 1.152-.26 2.243-.723 3.218-.266.558.107 1.282.725 1.282m0 0h3.126c1.026 0 1.945.694 2.054 1.715.045.422.068.85.068 1.285a11.95 11.95 0 0 1-2.649 7.521c-.388.482-.987.729-1.605.729H13.48c-.483 0-.964-.078-1.423-.23l-3.114-1.04a4.501 4.501 0 0 0-1.423-.23H5.904M14.25 9h2.25M5.904 18.75c.083.205.173.405.27.602.197.4-.078.898-.523.898h-.908c-.889 0-1.713-.518-1.972-1.368a12 12 0 0 1-.521-3.507c0-1.553.295-3.036.831-4.398C3.387 9.953 4.167 9.5 5 9.5h1.053c.472 0 .745.556.5.96a8.958 8.958 0 0 0-1.302 4.665c0 1.194.232 2.333.654 3.375Z"/>
      </svg>
    ),
    title: 'Confirma o descarta',
    desc: 'Vota si el problema sigue ahí o ya fue resuelto. Tu opinión ayuda a priorizar la atención municipal.',
  },
];

export default function OnboardingOverlay() {
  const [slide, setSlide]     = useState(0);
  const [visible, setVisible] = useState(() => localStorage.getItem('onboarded') !== '1');

  const done = () => { localStorage.setItem('onboarded', '1'); setVisible(false); };
  const next = () => { if (slide < SLIDES.length - 1) setSlide(s => s + 1); else done(); };

  if (!visible) return null;

  const s = SLIDES[slide];
  const isLast = slide === SLIDES.length - 1;

  return (
    <div className="fixed inset-0 z-[2000] bg-black/75 flex items-center justify-center px-5">
      <div className="bg-[#0E0E16] border border-[#1E1E2C] rounded-3xl w-full max-w-sm p-8 flex flex-col items-center text-center gap-5 shadow-[0_24px_60px_rgba(0,0,0,0.8)]">

        {/* Icon */}
        <div className="w-24 h-24 rounded-full bg-[#FF6900]/10 flex items-center justify-center">
          {s.icon}
        </div>

        {/* Text */}
        <div>
          <h2 className="text-2xl font-extrabold text-[#EDEDF0] mb-2">{s.title}</h2>
          <p className="text-[#52526E] text-sm leading-relaxed">{s.desc}</p>
        </div>

        {/* Dots */}
        <div className="flex gap-2">
          {SLIDES.map((_, i) => (
            <div key={i}
              className="h-2 rounded-full transition-all"
              style={{
                width: i === slide ? '24px' : '8px',
                backgroundColor: i === slide ? '#FF6900' : '#2A2A38',
              }}
            />
          ))}
        </div>

        {/* Primary button */}
        <button onClick={next} type="button"
          className="w-full h-12 bg-[#FF6900] rounded-2xl font-bold text-white text-sm shadow-[0_6px_24px_rgba(255,105,0,0.4)] active:scale-[0.98] transition-transform">
          {isLast ? 'Entendido' : 'Siguiente →'}
        </button>

        {/* Skip */}
        {!isLast && (
          <button onClick={done} type="button" className="text-[#3A3A50] text-xs -mt-2">
            Saltar tutorial
          </button>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Mount OnboardingOverlay in HomeScreen**

In `mobile/src/screens/HomeScreen.jsx`, add import:

```jsx
import OnboardingOverlay from '../components/OnboardingOverlay';
```

At the end of the JSX, right before the closing `</div>` of the root element (after `</ReportSheet>`), add:

```jsx
      <OnboardingOverlay />
```

- [ ] **Step 3: Verify in dev**

```bash
cd mobile && npm run dev
```

1. Open `http://localhost:5173/app/` in a fresh private/incognito window (no localStorage)
2. Overlay appears immediately over the map — Slide 1 "Explora reportes"
3. Tap "Siguiente →" → Slide 2 with wider dot indicator
4. Tap "Siguiente →" → Slide 3, button text changes to "Entendido", no "Saltar" link
5. Tap "Entendido" → overlay dismisses, map is usable
6. Reload page → overlay does NOT appear again (localStorage `onboarded=1`)
7. To reset: open DevTools → Application → Local Storage → delete `onboarded` key → reload

- [ ] **Step 4: Build and deploy**

```bash
cd mobile && npm run build && python deploy.py
```

- [ ] **Step 5: Commit**

```bash
git add mobile/src/components/OnboardingOverlay.jsx mobile/src/screens/HomeScreen.jsx
git commit -m "feat(pwa): first-visit onboarding overlay with 3 slides"
```

---

## Self-Review

**Spec coverage:**
- ✅ Push notification when admin resolves report — Task 4
- ✅ Push subscription saved per user in DB — Task 4 Steps 4–5
- ✅ Permission requested after login — Task 4 Step 11
- ✅ Notification taps open /my-reports — Task 4 Step 9 (sw.js notificationclick)
- ✅ Guest users: no push subscription attempted (effect gated on `user`) — Task 4 Step 11
- ✅ Onboarding 3 slides — Task 5 Step 1
- ✅ Shows only once (localStorage flag) — Task 5 Step 1 (`onboarded`)
- ✅ Skip button on non-last slides — Task 5 Step 1
- ✅ Guest-friendly (no auth needed for onboarding) — Task 5

**Placeholder scan:** Step 6 says "read admin.js, inject code block" without showing the exact insertion — this is intentional because the admin route file structure is unknown until Step 6's grep output is seen. The code block to inject is fully specified.

**Type consistency:**
- `subscribeToPush()` imported from `usePushNotifications.js` in HomeScreen ✅
- `client.post('/push-subscriptions', { subscription: sub.toJSON() })` matches the server route `req.body.subscription` ✅
- `sub.subscription` from DB is passed to `webpush.sendNotification()` — the stored value is `JSON.stringify(subscription)` from the client's `sub.toJSON()` which is a valid `PushSubscription` serialization ✅
