# MejoraCIT PWA — Next Improvements Design

**Date:** 2026-05-15
**Status:** Approved
**Context:** All 9 Waze-inspired features from the previous plan are in production. This spec covers the next wave of improvements, organized in 3 priority tiers.

## Background

Two dominant user complaints:
1. "¿Qué pasó con mi reporte?" — citizens don't know when their report is resolved
2. "No entiendo cómo funciona la app" — first-time users are confused

Most users are guests (no login), but registration exists. Admins resolve reports via the admin panel. Priority: deliver value to guests immediately, then close the feedback loop for registered users.

---

## Wave 1 — Quick Wins (~2-3 days)

### 1. Description + Severity in ReportSheet

**Problem:** ReportSheet Step 2 has no description or severity field, reducing data quality of submitted reports.

**Solution:** Add to Step 2 of `mobile/src/components/ReportSheet.jsx`:
- Optional `<textarea>` for description (max 300 chars, placeholder: "¿Qué está pasando exactamente?")
- Severity selector: 3 pills — Bajo / Medio / Alto (maps to `low` / `medium` / `high`)
- Both fields passed to the existing `createIncident()` call — backend already accepts them

**Data flow:** `ReportSheet` state → `createIncident({ type, lat, lng, description, severity, media_urls })` → existing POST /incidents

**No backend changes required.**

---

### 2. Map Type Filters

**Problem:** When many incidents are on the map, users can't isolate what they care about.

**Solution:** Horizontally scrollable chip row, rendered above the FAB in `HomeScreen`. Each chip corresponds to an incident type with its brand color.

- State: `activeFilters: Set<string>` in HomeScreen (default: all active)
- Filtering is client-side — `incidents.filter(i => activeFilters.has(i.type))` before passing to `ClusteredMarkers`
- Chips: Bache · Policía · Basura · Accidente · Luminaria · Otro
- Active chip: filled color background. Inactive: outlined. Tap toggles.
- "Todos" chip resets all filters

**No backend changes required. Guest-friendly.**

---

### 3. PWA Install Prompt

**Problem:** Most users visit via browser and don't know they can install the app to the home screen.

**Solution:** `usePWAInstall` custom hook in `mobile/src/hooks/`:
- Listens for `beforeinstallprompt` event, stores the deferred prompt
- Tracks visit count in `localStorage` (`pwa_visits`)
- After 2nd visit AND the event is available: shows install banner at bottom of HomeScreen (above FAB)
- Banner: app icon + "Instalar MejoraCIT para acceso rápido" + [Instalar] [×]
- Dismissing permanently sets `pwa_dismissed=1` in `localStorage`
- On iOS (no `beforeinstallprompt`): show manual instructions toast on 3rd visit

**No backend changes required. Guest-friendly.**

---

## Wave 2 — Loop Closers (~3-5 days)

### 4. Push Notifications

**Problem:** Registered users who submitted a report never know when it's resolved.

**Solution:** Web Push notifications triggered when admin changes report status to `resolved`.

**Frontend:**
- After login: call `Notification.requestPermission()`
- On grant: generate Web Push subscription via `navigator.serviceWorker.ready.then(sw => sw.pushManager.subscribe(...))`
- POST subscription object to `POST /api/push-subscriptions` (new endpoint)
- Guest users see a persistent banner on MyReportsScreen: "Regístrate para recibir actualizaciones"

**Backend (`/opt/mejoracit/api/`):**
- New table: `push_subscriptions (id, user_id, subscription jsonb, created_at)`
- New route: `POST /api/push-subscriptions` — upserts subscription for authenticated user
- `npm install web-push` on server; configure VAPID keys (generate once, store in `.env`)
- In the existing admin route that updates incident status: when `status = 'resolved'`, query all subscriptions for `user_id` of the incident, send push via `webpush.sendNotification()`
- Push payload: `{ title: "MejoraCIT", body: "Tu reporte ${tracking_id} fue resuelto ✓", url: "/app/my-reports" }`

**Requires service worker** (added in Wave 3, but can be a minimal SW in Wave 2 just for push).

---

### 5. First-Visit Onboarding

**Problem:** New users don't know how to use the app — how to see reports, how to submit, how to vote.

**Solution:** 3-slide overlay that appears on first visit only.

- Flag: `localStorage.getItem('onboarded') === '1'`
- Overlay covers the map with a semi-transparent dark backdrop
- 3 slides with large icon, bold title, short description:
  - Slide 1 — "Explora reportes" / Toca cualquier marcador en el mapa para ver detalles
  - Slide 2 — "Reporta un problema" / Toca el botón naranja + para enviar un reporte
  - Slide 3 — "Confirma o descarta" / Vota si el problema sigue ahí o ya fue resuelto
- Dot indicators, swipe gesture (touch events), and "Siguiente" / "Entendido" buttons
- On "Entendido": set `onboarded=1`, dismiss overlay
- Skip button available on all slides

**Component:** `mobile/src/components/OnboardingOverlay.jsx`
**No backend changes required. Guest-friendly.**

---

## Wave 3 — Enrichment (~1 week)

### 6. Comments on Reports

**Problem:** Citizens want to add updates to existing reports ("sigue igual", "ya lo taparon a medias").

**Solution:** Comment section at the bottom of `IncidentCard`.

**Frontend:**
- `IncidentCard` gets a new "Comentarios" collapsible section, lazy-loaded on open
- Input field + "Comentar" button (only visible to logged-in users)
- Guests see comments in read-only mode
- Comments show: avatar initial, username truncated, text, timeAgo

**Backend:**
- New table: `incident_comments (id, incident_id, user_id, body text, created_at)`
- `GET /incidents/:id/comments` — public, returns last 20 comments
- `POST /incidents/:id/comments` — authenticated, body max 300 chars

---

### 7. Edit / Delete My Reports

**Problem:** Users can't fix a mistake in their report or remove a duplicate.

**Solution:** Three-dot menu (···) on each card in `MyReportsScreen`.

**Rules:**
- Edit: only if `status = 'pending'`. Can edit description only (not type, not location).
- Delete: only if `status = 'pending'`. Soft-delete (sets `status = 'deleted'`, excluded from public map).
- Confirmed action: "¿Eliminar este reporte?" modal before delete.

**Backend:**
- `PATCH /incidents/:id` — authenticated, validates `req.user.id === incident.user_id`, updates `description` only
- `DELETE /incidents/:id` — authenticated, validates ownership, sets `status = 'deleted'`
- **Important:** The existing public incidents query uses `WHERE status != 'resolved'` — must update to `WHERE status NOT IN ('resolved', 'deleted')` so soft-deleted reports don't appear on the public map.

---

### 8. Incident Heatmap

**Problem:** Hard to see which zones of the city have the most problems at a glance.

**Solution:** Heatmap overlay using `leaflet.heat`, toggled via a layers button in HomeScreen.

- New layers toggle button (stack icon) in the top-left of the map
- When heatmap is ON: `ClusteredMarkers` hides, `leaflet.heat` renders using the same `incidents` array already in state
- Heatmap intensity based on incident count per location
- No extra API call needed

**No backend changes required.**

---

### 9. Public Stats Screen

**Problem:** No visibility into the city's overall reporting activity or resolution rate.

**Solution:** New screen `/stats` linked from a chart icon in HomeScreen top-bar.

**Displays:**
- Total reports submitted
- % resolved (green pill)
- Top 3 incident types (bar chart, CSS only)
- Reports per week — last 8 weeks (sparkline, CSS only)

**Backend:**
- New endpoint: `GET /api/stats` (public) — single query aggregating incidents table
- Returns: `{ total, resolved, by_type: [{type, count}], by_week: [{week, count}] }`

**Component:** `mobile/src/screens/StatsScreen.jsx`

---

### 10. Offline Mode / Service Worker

**Problem:** App fails completely without internet. Users in poor coverage areas can't report.

**Solution:** `vite-plugin-pwa` with Workbox for caching strategy + IndexedDB queue for offline reports.

**Caching:**
- App shell (JS/CSS/HTML) → CacheFirst
- CartoDB tiles → CacheFirst with 500-tile limit
- `/api/incidents` → NetworkFirst with 24h stale fallback (stored in IndexedDB via `idb-keyval`)

**Offline reporting:**
- If `navigator.onLine === false` when submitting: save report to `outbox` in IndexedDB
- Banner: "Sin conexión — tu reporte se enviará cuando vuelva la señal"
- On `online` event: drain the outbox, submit each queued report, show toast per success

**Push subscription (Wave 2) requires this service worker to exist**, so if Wave 2 is implemented before Wave 3, create a minimal SW first (push only, no caching), then expand in Wave 3.

---

## File Map Summary

| Wave | File | Action |
|------|------|--------|
| 1 | `mobile/src/components/ReportSheet.jsx` | Add description + severity fields |
| 1 | `mobile/src/screens/HomeScreen.jsx` | Add filter chips, install banner |
| 1 | `mobile/src/hooks/usePWAInstall.js` | Create hook |
| 2 | `mobile/src/components/OnboardingOverlay.jsx` | Create |
| 2 | `mobile/src/screens/HomeScreen.jsx` | Mount OnboardingOverlay |
| 2 | `mobile/src/hooks/usePushNotifications.js` | Create hook |
| 2 | Server: new `push_subscriptions` table | Migration |
| 2 | Server: `POST /api/push-subscriptions` | New route |
| 2 | Server: admin resolve handler | Add push trigger |
| 3 | `mobile/src/components/IncidentCard.jsx` | Add comments section |
| 3 | `mobile/src/screens/MyReportsScreen.jsx` | Add edit/delete menu |
| 3 | `mobile/src/screens/StatsScreen.jsx` | Create |
| 3 | `mobile/src/App.jsx` | Add /stats route |
| 3 | `mobile/src/screens/HomeScreen.jsx` | Add heatmap toggle, stats link |
| 3 | `mobile/vite.config.js` | Add vite-plugin-pwa |
| 3 | `mobile/src/sw.js` | Service worker (offline + push) |
| 3 | Server: `GET /api/stats` | New route |
| 3 | Server: `GET /incidents/:id/comments` | New route |
| 3 | Server: `POST /incidents/:id/comments` | New route |
| 3 | Server: `PATCH /incidents/:id` | New route |
| 3 | Server: `DELETE /incidents/:id` | New route |

## Non-Goals

- Native mobile app (React Native / Expo) — out of scope
- Admin mobile view — admin panel is web-only
- Multi-language support
- Route planning around incidents
