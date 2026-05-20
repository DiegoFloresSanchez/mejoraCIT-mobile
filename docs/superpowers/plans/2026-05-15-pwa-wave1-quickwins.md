# PWA Wave 1 — Quick Wins Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add description + severity to ReportSheet, type-filter chips on the map, and a PWA install prompt — all guest-friendly, no auth required.

**Architecture:** All changes in `mobile/src/`. No backend changes. ReportSheet gets two new fields wired to the existing `createIncident()` call. HomeScreen gets a filter row that filters `incidents` in memory before passing to `ClusteredMarkers`. A new `usePWAInstall` hook wraps the `beforeinstallprompt` browser API. Each task ends with `cd mobile && npm run build && python deploy.py`.

**Tech Stack:** React 18 + Vite, Tailwind CSS, react-leaflet, deploy.py (paramiko SSH)

---

## File Map

| Action | File | Change |
|--------|------|--------|
| Modify | `mobile/src/components/ReportSheet.jsx` | Add severity pills + description textarea |
| Modify | `mobile/src/screens/HomeScreen.jsx` | Add filter chips, install banner, usePWAInstall hook |
| Create | `mobile/src/hooks/usePWAInstall.js` | PWA install prompt logic |

---

## Task 1: Description + Severity in ReportSheet

**Files:**
- Modify: `mobile/src/components/ReportSheet.jsx`

- [ ] **Step 1: Add severity and description state**

In `mobile/src/components/ReportSheet.jsx`, find the existing state declarations block (lines 16–21):

```jsx
  const [step, setStep]         = useState(1);
  const [category, setCategory] = useState(null);
  const [photoFile, setPhoto]   = useState(null);
  const [preview, setPreview]   = useState(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
```

Replace with:

```jsx
  const [step, setStep]         = useState(1);
  const [category, setCategory] = useState(null);
  const [photoFile, setPhoto]   = useState(null);
  const [preview, setPreview]   = useState(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
  const [severity, setSeverity] = useState('medium');
  const [description, setDescription] = useState('');
```

- [ ] **Step 2: Include severity and description in reset()**

Find the `reset` function (line 23):

```jsx
  const reset = () => { setStep(1); setCategory(null); setPhoto(null); setPreview(null); setError(''); setLoading(false); };
```

Replace with:

```jsx
  const reset = () => { setStep(1); setCategory(null); setPhoto(null); setPreview(null); setError(''); setLoading(false); setSeverity('medium'); setDescription(''); };
```

- [ ] **Step 3: Pass severity and description to createIncident**

Find `handleSubmit` (lines 34–46):

```jsx
  const handleSubmit = async () => {
    setLoading(true); setError('');
    try {
      let media_urls = [];
      if (photoFile) media_urls = [await uploadPhoto(photoFile)];
      const result = await createIncident({ type: category.id, lat, lng, media_urls });
```

Replace just the `createIncident` call line:

```jsx
      const result = await createIncident({ type: category.id, severity, description: description.trim() || undefined, lat, lng, media_urls });
```

- [ ] **Step 4: Add severity pills to Step 2 JSX**

In Step 2 JSX (the `/* Step 2 — confirm + photo */` block), after the closing `</div>` of the category badge block and before the `{/* Location */}` div, insert:

```jsx
            {/* Severity */}
            <p className="text-[10px] font-bold tracking-widest text-[#3A3A50] uppercase mb-2">Severidad</p>
            <div className="flex gap-2 mb-4">
              {[
                { id: 'low',    label: 'Bajo',  color: '#22C55E' },
                { id: 'medium', label: 'Medio', color: '#F59E0B' },
                { id: 'high',   label: 'Alto',  color: '#EF4444' },
              ].map(s => (
                <button key={s.id} type="button" onClick={() => setSeverity(s.id)}
                  className="flex-1 py-2.5 rounded-xl border text-xs font-bold transition-colors"
                  style={severity === s.id
                    ? { backgroundColor: s.color + '20', borderColor: s.color, color: s.color }
                    : { backgroundColor: 'transparent', borderColor: '#1E1E2C', color: '#52526E' }}>
                  {s.label}
                </button>
              ))}
            </div>
```

- [ ] **Step 5: Add description textarea to Step 2 JSX**

After the location block (after the `{usingFallback && ...}` conditional) and before the `{/* Photo */}` label, insert:

```jsx
            {/* Description */}
            <p className="text-[10px] font-bold tracking-widest text-[#3A3A50] uppercase mb-2">Descripción (opcional)</p>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              maxLength={300}
              rows={3}
              placeholder="¿Qué está pasando exactamente?"
              className="w-full bg-[#09090F] border border-[#1A1A26] rounded-xl px-3 py-2.5 text-sm text-[#EDEDF0] placeholder-[#3A3A50] resize-none mb-1 focus:outline-none focus:border-[#FF6900]"
            />
            <p className="text-[#3A3A50] text-[10px] text-right mb-4">{description.length}/300</p>
```

- [ ] **Step 6: Verify in dev**

```bash
cd mobile && npm run dev
```

Open `http://localhost:5173/app/`. Tap FAB → select a category → Step 2 should show:
1. Category badge
2. Severity pills — "Medio" pre-selected in amber
3. Location row
4. Description textarea with char counter
5. Photo upload
6. Send button

Tap "Bajo" → pill turns green. Tap "Alto" → pill turns red. Type in textarea → counter updates.

- [ ] **Step 7: Build and deploy**

```bash
cd mobile && npm run build && python deploy.py
```

- [ ] **Step 8: Commit**

```bash
git add mobile/src/components/ReportSheet.jsx
git commit -m "feat(pwa): description + severity fields in ReportSheet"
```

---

## Task 2: Map Type Filter Chips

**Files:**
- Modify: `mobile/src/screens/HomeScreen.jsx`

- [ ] **Step 1: Add activeFilters state**

In `mobile/src/screens/HomeScreen.jsx`, after the `pickingLocation` state (line 107), add:

```jsx
  const [activeFilters, setActiveFilters] = useState(
    () => new Set(['pothole', 'crime', 'garbage', 'accident', 'lighting', 'other', 'flood'])
  );
```

- [ ] **Step 2: Derive filteredIncidents**

After the `hasVoted` line (line 159), add:

```jsx
  const filteredIncidents = incidents.filter(i => activeFilters.has(i.type));
```

- [ ] **Step 3: Pass filteredIncidents to ClusteredMarkers**

Find in JSX (line 195–199):

```jsx
        <ClusteredMarkers
          incidents={incidents}
          onSelect={setSelected}
          pickingLocation={pickingLocation}
        />
```

Replace `incidents={incidents}` with `incidents={filteredIncidents}`.

- [ ] **Step 4: Adjust locate button position**

Find the locate button className (line 246):

```jsx
          className={`absolute right-5 z-[1000] w-11 h-11 rounded-full bg-[#0E0E16] border border-[#1E1E2C] flex items-center justify-center shadow-md ${selected ? 'bottom-[22rem]' : 'bottom-[7rem]'}`}
```

Replace with (moves up to make room for filter chips):

```jsx
          className={`absolute right-5 z-[1000] w-11 h-11 rounded-full bg-[#0E0E16] border border-[#1E1E2C] flex items-center justify-center shadow-md ${selected ? 'bottom-[22rem]' : 'bottom-[9.5rem]'}`}
```

- [ ] **Step 5: Add filter chip row to JSX**

After the `{/* Picking-location hint strip */}` block (after line 228) and before `{/* FAB */}`, insert:

```jsx
      {/* Filter chips */}
      {!pickingLocation && !sheetOpen && !selected && (
        <div className="absolute bottom-24 left-0 right-0 z-[1000] px-3">
          <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
            <button
              type="button"
              onClick={() => setActiveFilters(new Set(['pothole', 'crime', 'garbage', 'accident', 'lighting', 'other', 'flood']))}
              className="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border border-[#1E1E2C] bg-[#0E0E16] text-[#52526E]">
              Todos
            </button>
            {[
              { id: 'pothole',  name: 'Bache',     color: '#EF4444' },
              { id: 'crime',    name: 'Policía',   color: '#3B82F6' },
              { id: 'garbage',  name: 'Basura',    color: '#6B7280' },
              { id: 'accident', name: 'Accidente', color: '#F59E0B' },
              { id: 'lighting', name: 'Luminaria', color: '#EAB308' },
              { id: 'other',    name: 'Otro',      color: '#8B5CF6' },
            ].map(f => {
              const active = activeFilters.has(f.id);
              return (
                <button key={f.id} type="button"
                  onClick={() => setActiveFilters(prev => {
                    const next = new Set(prev);
                    if (next.has(f.id)) next.delete(f.id); else next.add(f.id);
                    return next;
                  })}
                  className="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors"
                  style={active
                    ? { backgroundColor: f.color + '20', borderColor: f.color, color: f.color }
                    : { backgroundColor: '#0E0E16', borderColor: '#1E1E2C', color: '#52526E' }}>
                  {f.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
```

- [ ] **Step 6: Verify in dev**

```bash
cd mobile && npm run dev
```

Open `http://localhost:5173/app/`. When no incident is selected and no sheet open:
- A horizontal scrollable chip row appears above the FAB
- "Todos" chip + 6 colored type chips
- Tap "Bache" → chip turns red, only Bache markers remain on map
- Tap "Bache" again → deactivates, all markers return
- Tap "Todos" → all filters reset
- Chips disappear when an incident card is showing or sheet is open

- [ ] **Step 7: Build and deploy**

```bash
cd mobile && npm run build && python deploy.py
```

- [ ] **Step 8: Commit**

```bash
git add mobile/src/screens/HomeScreen.jsx
git commit -m "feat(pwa): map type filter chips with client-side filtering"
```

---

## Task 3: PWA Install Prompt

**Files:**
- Create: `mobile/src/hooks/usePWAInstall.js`
- Modify: `mobile/src/screens/HomeScreen.jsx`

- [ ] **Step 1: Create usePWAInstall hook**

Create `mobile/src/hooks/usePWAInstall.js`:

```js
import { useEffect, useState } from 'react';

export default function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showBanner, setShowBanner]         = useState(false);

  useEffect(() => {
    if (localStorage.getItem('pwa_dismissed') === '1') return;

    const visits = parseInt(localStorage.getItem('pwa_visits') || '0', 10) + 1;
    localStorage.setItem('pwa_visits', String(visits));

    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      if (visits >= 2) setShowBanner(true);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const install = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    setShowBanner(false);
  };

  const dismiss = () => {
    localStorage.setItem('pwa_dismissed', '1');
    setShowBanner(false);
  };

  return { showBanner, install, dismiss };
}
```

- [ ] **Step 2: Import usePWAInstall in HomeScreen**

In `mobile/src/screens/HomeScreen.jsx`, add to the imports at the top (after the existing imports):

```jsx
import usePWAInstall from '../hooks/usePWAInstall';
```

- [ ] **Step 3: Call the hook in HomeScreen**

After the `pickingLocation` state declaration, add:

```jsx
  const { showBanner: showInstallBanner, install: installPWA, dismiss: dismissInstall } = usePWAInstall();
```

- [ ] **Step 4: Add install banner to JSX**

After the `{/* Filter chips */}` block and before `{/* FAB */}`, insert:

```jsx
      {/* PWA install banner */}
      {showInstallBanner && !sheetOpen && !selected && !pickingLocation && (
        <div className="absolute bottom-[13.5rem] left-3 right-3 z-[1000] flex items-center gap-3 bg-[#0E0E16] border border-[#1E1E2C] rounded-2xl px-4 py-3 shadow-[0_4px_20px_rgba(0,0,0,0.5)]">
          <div className="w-10 h-10 rounded-xl bg-[#FF6900]/10 flex items-center justify-center shrink-0">
            <svg className="w-5 h-5 text-[#FF6900]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3"/>
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[#EDEDF0] text-sm font-bold leading-tight">Instalar MejoraCIT</p>
            <p className="text-[#52526E] text-xs">Acceso rápido desde tu pantalla de inicio</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={installPWA} type="button"
              className="bg-[#FF6900] text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-[0_4px_12px_rgba(255,105,0,0.3)]">
              Instalar
            </button>
            <button onClick={dismissInstall} type="button" aria-label="Descartar">
              <svg className="w-4 h-4 text-[#3A3A50]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" d="M6 18 18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </div>
      )}
```

- [ ] **Step 5: Verify in dev (Chrome DevTools)**

```bash
cd mobile && npm run dev
```

In Chrome: open DevTools → Application → Manifest. Check that the app is installable. To simulate the `beforeinstallprompt` event:
- Open DevTools Console, run: `window.dispatchEvent(new Event('beforeinstallprompt'))` — won't work perfectly but can inspect the hook state.
- Better: set `pwa_visits` to `'2'` in localStorage (Application → Local Storage), reload — if the prompt fires, the banner will appear.
- Tap "Instalar" → browser install dialog appears. Tap "Descartar" → banner disappears and `pwa_dismissed=1` is set in localStorage and never shows again.

- [ ] **Step 6: Build and deploy**

```bash
cd mobile && npm run build && python deploy.py
```

- [ ] **Step 7: Commit**

```bash
git add mobile/src/hooks/usePWAInstall.js mobile/src/screens/HomeScreen.jsx
git commit -m "feat(pwa): install prompt banner after 2nd visit"
```

---

## Self-Review

**Spec coverage:**
- ✅ Description field in ReportSheet — Task 1
- ✅ Severity selector in ReportSheet — Task 1
- ✅ Map type filters (client-side) — Task 2
- ✅ "Todos" reset chip — Task 2
- ✅ Chips hidden when incident selected or sheet open — Task 2
- ✅ PWA install prompt after 2nd visit — Task 3
- ✅ Dismiss permanently via localStorage — Task 3
- ✅ No backend changes required — verified

**Placeholder scan:** None found.

**Type consistency:**
- `filteredIncidents` defined in Task 2 Step 2, used in ClusteredMarkers prop in Step 3 ✅
- `usePWAInstall` returns `{ showBanner, install, dismiss }` — consumed as `showInstallBanner`, `installPWA`, `dismissInstall` ✅
- `activeFilters` is a `Set<string>` — `.has(f.id)` and `new Set(prev)` operations are correct ✅
