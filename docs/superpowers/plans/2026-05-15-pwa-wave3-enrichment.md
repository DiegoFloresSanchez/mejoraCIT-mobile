# PWA Wave 3 — Enrichment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add comments on reports, edit/delete own reports, incident heatmap overlay, a public stats screen, and full offline support with service worker caching and report queue.

**Architecture:** All features are independent and can be implemented in any order within this wave. Comments require new DB table + 2 server routes. Edit/delete require 2 server routes + a fix to the public incidents query. Heatmap uses `leaflet.heat` with the incidents already in state. Stats adds a new server endpoint + new screen. Offline uses `vite-plugin-pwa` with an `injectManifest` strategy, replacing the minimal `sw.js` from Wave 2, plus `idb-keyval` for the report outbox. Each task ends with `cd mobile && npm run build && python deploy.py`.

**Tech Stack:** React 18 + Vite, `vite-plugin-pwa` + Workbox, `leaflet.heat`, `idb-keyval`, Tailwind CSS, paramiko SSH

**Server SSH pattern:**
```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')
_, o, _ = c.exec_command('YOUR COMMAND')
print(o.read().decode())
c.close()
```

---

## File Map

| Action | File | Change |
|--------|------|--------|
| Modify | `mobile/src/components/IncidentCard.jsx` | Add collapsible comments section |
| Modify | `mobile/src/api/incidents.js` | Add listComments(), addComment(), updateIncident(), deleteIncident(), fetchStats() |
| Modify | `mobile/src/screens/MyReportsScreen.jsx` | Add ··· menu with edit/delete |
| Modify | `mobile/src/screens/HomeScreen.jsx` | Add heatmap toggle, stats link, online/offline banner |
| Create | `mobile/src/screens/StatsScreen.jsx` | Public stats dashboard |
| Modify | `mobile/src/App.jsx` | Add /stats route |
| Modify | `mobile/vite.config.js` | Add vite-plugin-pwa with injectManifest |
| Modify | `mobile/src/sw.js` | Full service worker (push + cache + offline queue) |
| Server | `incident_comments` table | New |
| Server | `GET/POST /incidents/:id/comments` | New routes in mobile.js |
| Server | `PATCH/DELETE /incidents/:id` | New routes in mobile.js |
| Server | Public incidents query | Fix `status NOT IN ('resolved','deleted')` |
| Server | `GET /stats` | New route in mobile.js |

---

## Task 6: Comments on Reports

**Files:**
- Modify: `mobile/src/api/incidents.js`
- Modify: `mobile/src/components/IncidentCard.jsx`
- Server: new table + 2 routes

- [ ] **Step 1: Create incident_comments table**

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

sql = """
CREATE TABLE IF NOT EXISTS incident_comments (
  id SERIAL PRIMARY KEY,
  incident_id INTEGER NOT NULL,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 300),
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_comments_incident ON incident_comments(incident_id);
"""
_, o, _ = c.exec_command(f"docker exec mejoracit-db-1 psql -U postgres -d mejoracit -c \"{sql.strip()}\" 2>&1")
print(o.read().decode())
c.close()
```

Expected: `CREATE TABLE` and `CREATE INDEX`.

Note: `incident_id` references `incidents` but incidents may use integer or UUID — check the incidents table schema first:

```python
_, o, _ = c.exec_command("docker exec mejoracit-db-1 psql -U postgres -d mejoracit -c '\\d incidents' 2>&1")
print(o.read().decode())
```

If `incidents.id` is UUID, change `incident_id INTEGER` to `incident_id UUID`. If it's SERIAL/integer, keep as INTEGER.

- [ ] **Step 2: Add GET/POST /incidents/:id/comments routes to server**

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

_, o, _ = c.exec_command('cat /opt/mejoracit/api/src/routes/mobile.js')
content = o.read().decode()

comment_routes = """
// GET /api/mobile/incidents/:id/comments
router.get('/incidents/:id/comments', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.id, c.body, c.created_at, p.full_name AS username
       FROM incident_comments c
       JOIN profiles p ON p.id = c.user_id
       WHERE c.incident_id = $1
       ORDER BY c.created_at DESC
       LIMIT 20`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    console.error('[comments get]', err.message);
    res.status(500).json({ error: 'Error interno' });
  }
});

// POST /api/mobile/incidents/:id/comments
router.post('/incidents/:id/comments', async (req, res) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'No autenticado' });
  let user;
  try {
    const jwt = require('jsonwebtoken');
    user = jwt.verify(header.slice(7), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Token inválido' });
  }
  const body = (req.body?.body ?? '').trim();
  if (!body || body.length > 300) return res.status(400).json({ error: 'Comentario inválido (1-300 chars)' });
  try {
    const { rows: [comment] } = await pool.query(
      `INSERT INTO incident_comments (incident_id, user_id, body)
       VALUES ($1, $2, $3)
       RETURNING id, body, created_at`,
      [req.params.id, user.id, body]
    );
    res.json({ ...comment, username: user.full_name ?? user.email });
  } catch (err) {
    console.error('[comments post]', err.message);
    res.status(500).json({ error: 'Error al comentar' });
  }
});

"""

content = content.replace('module.exports = router;', comment_routes + 'module.exports = router;')

sftp = c.open_sftp()
with sftp.open('/opt/mejoracit/api/src/routes/mobile.js', 'w') as f:
    f.write(content)
sftp.close()

_, o2, _ = c.exec_command('cd /opt/mejoracit && docker compose build api 2>&1 && docker compose up -d api 2>&1', timeout=300)
print(o2.read().decode()[-1000:])
c.close()
```

- [ ] **Step 3: Add listComments and addComment to incidents.js**

In `mobile/src/api/incidents.js`, add two lines at the end:

```js
export const listComments  = (id)       => client.get(`/incidents/${id}/comments`).then(r => r.data);
export const addComment    = (id, body) => client.post(`/incidents/${id}/comments`, { body }).then(r => r.data);
```

- [ ] **Step 4: Add comments section to IncidentCard**

In `mobile/src/components/IncidentCard.jsx`, replace the entire file with:

```jsx
import { useState, useEffect } from 'react';
import { listComments, addComment } from '../api/incidents';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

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

function timeAgo(isoString) {
  if (!isoString) return '';
  const diff = (Date.now() - new Date(isoString)) / 1000;
  if (diff < 60)    return 'hace un momento';
  if (diff < 3600)  return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  return `hace ${Math.floor(diff / 86400)} d`;
}

export default function IncidentCard({ incident: sel, hasVoted, onVote, onClose }) {
  const { user } = useAuth();
  const [comments, setComments]         = useState([]);
  const [commentText, setCommentText]   = useState('');
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [posting, setPosting]           = useState(false);

  useEffect(() => {
    setComments([]);
    setCommentText('');
    setCommentsOpen(false);
  }, [sel?.id]);

  useEffect(() => {
    if (commentsOpen && sel) {
      listComments(sel.id).then(setComments).catch(console.error);
    }
  }, [commentsOpen, sel]);

  if (!sel) return null;

  const cat = CAT[sel.type] || CAT.other;
  const sev = SEV[sel.severity] || SEV.medium;
  const firstPhoto = Array.isArray(sel.media_urls) && sel.media_urls.length > 0
    ? sel.media_urls[0] : null;

  const handleComment = async () => {
    if (!commentText.trim()) return;
    setPosting(true);
    try {
      const c = await addComment(sel.id, commentText.trim());
      setComments(prev => [c, ...prev]);
      setCommentText('');
    } catch {
      toast.error('No se pudo publicar el comentario.');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="absolute bottom-6 left-3 right-3 z-[1000] bg-[#0E0E16] border border-[#1E1E2C] rounded-3xl shadow-[0_-8px_40px_rgba(0,0,0,0.6)] overflow-hidden">

      {firstPhoto && (
        <img src={firstPhoto} alt="Foto del incidente" className="w-full h-36 object-cover" />
      )}

      <div className="p-4">
        {/* Header row */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-full text-xs font-bold"
              style={{ backgroundColor: cat.color + '20', color: cat.color }}>
              {cat.name}
            </span>
            <span className="px-2 py-1 rounded-lg text-[10px] font-bold"
              style={{ backgroundColor: sev.color + '20', color: sev.color }}>
              {sev.label}
            </span>
          </div>
          <button onClick={onClose} aria-label="Cerrar"
            className="w-7 h-7 rounded-lg bg-[#1A1A26] flex items-center justify-center text-[#52526E] shrink-0">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" d="M6 18 18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        {/* Time + folio */}
        <div className="flex items-center gap-2 mb-2">
          <span className="text-[#3A3A50] text-[11px]">{timeAgo(sel.created_at)}</span>
          {sel.tracking_id && (
            <>
              <span className="text-[#2A2A38] text-[11px]">·</span>
              <span className="text-[#3A3A50] text-[11px] font-mono">{sel.tracking_id}</span>
            </>
          )}
        </div>

        {sel.description && (
          <p className="text-[#8888A0] text-sm leading-5 mb-3 line-clamp-2">{sel.description}</p>
        )}

        <div className="h-px bg-[#1A1A26] mb-3" />

        {/* Vote buttons */}
        <div className="flex gap-2 mb-3">
          {[
            { type: 'up',   label: '¿Sigue ahí?', count: sel.upvotes   ?? 0, color: '#22C55E' },
            { type: 'down', label: 'Ya no está',   count: sel.downvotes ?? 0, color: '#EF4444' },
          ].map(v => (
            <button key={v.type} onClick={() => onVote(sel.id, v.type)} disabled={hasVoted}
              aria-label={`${v.label}: ${v.count} votos`}
              className="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl border text-xs font-bold disabled:opacity-40 transition-opacity"
              style={{ borderColor: v.color + '30', backgroundColor: v.color + '0E', color: hasVoted ? '#3A3A50' : v.color }}>
              {v.type === 'up'
                ? <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/></svg>
                : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z"/></svg>
              }
              {v.label} · {v.count}
            </button>
          ))}
        </div>

        {/* Comments toggle */}
        <button onClick={() => setCommentsOpen(o => !o)} type="button"
          className="w-full flex items-center justify-between text-[#52526E] text-xs font-semibold py-2 border-t border-[#1A1A26]">
          <span>Comentarios {comments.length > 0 ? `(${comments.length})` : ''}</span>
          <svg className={`w-4 h-4 transition-transform ${commentsOpen ? 'rotate-180' : ''}`}
            fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="m19 9-7 7-7-7"/>
          </svg>
        </button>

        {commentsOpen && (
          <div className="mt-2">
            {user && (
              <div className="flex gap-2 mb-3">
                <input
                  value={commentText}
                  onChange={e => setCommentText(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleComment()}
                  maxLength={300}
                  placeholder="Añadir comentario..."
                  className="flex-1 bg-[#09090F] border border-[#1A1A26] rounded-xl px-3 py-2 text-xs text-[#EDEDF0] placeholder-[#3A3A50] focus:outline-none focus:border-[#FF6900]"
                />
                <button onClick={handleComment} disabled={posting || !commentText.trim()} type="button"
                  className="px-3 py-2 bg-[#FF6900] text-white text-xs font-bold rounded-xl disabled:opacity-40 shrink-0">
                  {posting ? '...' : 'OK'}
                </button>
              </div>
            )}
            {!user && (
              <p className="text-[#3A3A50] text-xs text-center py-2 mb-2">Inicia sesión para comentar</p>
            )}
            {comments.length === 0
              ? <p className="text-[#3A3A50] text-xs text-center py-3">Sin comentarios aún</p>
              : comments.map(c => (
                  <div key={c.id} className="flex gap-2 mb-2.5">
                    <div className="w-6 h-6 rounded-full bg-[#1A1A26] flex items-center justify-center text-[10px] font-bold text-[#52526E] shrink-0 mt-0.5">
                      {(c.username ?? '?')[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-[#52526E] text-[10px] font-bold truncate">{c.username}</span>
                        <span className="text-[#2A2A38] text-[10px]">{timeAgo(c.created_at)}</span>
                      </div>
                      <p className="text-[#8888A0] text-xs leading-relaxed">{c.body}</p>
                    </div>
                  </div>
                ))
            }
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Verify comments in dev**

```bash
cd mobile && npm run dev
```

1. Tap a marker → IncidentCard opens
2. Tap "Comentarios" → section expands, "Sin comentarios aún" shows
3. If logged in: type a comment and tap OK → comment appears at top of list
4. If guest: "Inicia sesión para comentar" shows (read-only)
5. Switch to a different marker → comments reset, no stale data

- [ ] **Step 6: Build and deploy**

```bash
cd mobile && npm run build && python deploy.py
```

- [ ] **Step 7: Commit**

```bash
git add mobile/src/api/incidents.js mobile/src/components/IncidentCard.jsx
git commit -m "feat(pwa): comments on incident reports"
```

---

## Task 7: Edit and Delete My Reports

**Files:**
- Modify: `mobile/src/api/incidents.js`
- Modify: `mobile/src/screens/MyReportsScreen.jsx`
- Server: 2 routes + fix public query

- [ ] **Step 1: Fix public incidents query to exclude deleted**

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

_, o, _ = c.exec_command('cat /opt/mejoracit/api/src/routes/mobile.js')
content = o.read().decode()

old = "WHERE status != 'resolved'\n        AND location IS NOT NULL"
new = "WHERE status NOT IN ('resolved', 'deleted')\n        AND location IS NOT NULL"

if old in content:
    content = content.replace(old, new)
    print('Fixed public query')
else:
    print('Pattern not found — search manually:')
    for i, line in enumerate(content.split('\n')):
        if 'resolved' in line and 'status' in line:
            print(f'  line {i}: {line}')

sftp = c.open_sftp()
with sftp.open('/opt/mejoracit/api/src/routes/mobile.js', 'w') as f:
    f.write(content)
sftp.close()
print('Written.')
c.close()
```

- [ ] **Step 2: Add PATCH and DELETE routes to server**

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

_, o, _ = c.exec_command('cat /opt/mejoracit/api/src/routes/mobile.js')
content = o.read().decode()

edit_routes = """
// PATCH /api/mobile/incidents/:id  (edit description — own pending reports only)
router.patch('/incidents/:id', async (req, res) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'No autenticado' });
  let user;
  try {
    const jwt = require('jsonwebtoken');
    user = jwt.verify(header.slice(7), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Token inválido' });
  }
  const { description } = req.body ?? {};
  if (description !== undefined && description.length > 300)
    return res.status(400).json({ error: 'Descripción demasiado larga' });
  try {
    const { rows: [inc] } = await pool.query(
      'SELECT user_id, status FROM incidents WHERE id = $1', [req.params.id]
    );
    if (!inc) return res.status(404).json({ error: 'Reporte no encontrado' });
    if (inc.user_id !== user.id) return res.status(403).json({ error: 'No autorizado' });
    if (inc.status !== 'pending') return res.status(400).json({ error: 'Solo puedes editar reportes pendientes' });
    const { rows: [updated] } = await pool.query(
      'UPDATE incidents SET description = $1 WHERE id = $2 RETURNING id, description, tracking_id',
      [description?.trim() ?? null, req.params.id]
    );
    res.json(updated);
  } catch (err) {
    console.error('[patch incident]', err.message);
    res.status(500).json({ error: 'Error interno' });
  }
});

// DELETE /api/mobile/incidents/:id  (soft-delete — own pending reports only)
router.delete('/incidents/:id', async (req, res) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'No autenticado' });
  let user;
  try {
    const jwt = require('jsonwebtoken');
    user = jwt.verify(header.slice(7), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Token inválido' });
  }
  try {
    const { rows: [inc] } = await pool.query(
      'SELECT user_id, status FROM incidents WHERE id = $1', [req.params.id]
    );
    if (!inc) return res.status(404).json({ error: 'Reporte no encontrado' });
    if (inc.user_id !== user.id) return res.status(403).json({ error: 'No autorizado' });
    if (inc.status !== 'pending') return res.status(400).json({ error: 'Solo puedes eliminar reportes pendientes' });
    await pool.query("UPDATE incidents SET status = 'deleted' WHERE id = $1", [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error('[delete incident]', err.message);
    res.status(500).json({ error: 'Error interno' });
  }
});

"""

content = content.replace('module.exports = router;', edit_routes + 'module.exports = router;')

sftp = c.open_sftp()
with sftp.open('/opt/mejoracit/api/src/routes/mobile.js', 'w') as f:
    f.write(content)
sftp.close()

_, o2, _ = c.exec_command('cd /opt/mejoracit && docker compose build api 2>&1 && docker compose up -d api 2>&1', timeout=300)
print(o2.read().decode()[-1000:])
c.close()
```

- [ ] **Step 3: Add updateIncident and deleteIncident to incidents.js**

In `mobile/src/api/incidents.js`, add:

```js
export const updateIncident = (id, data) => client.patch(`/incidents/${id}`, data).then(r => r.data);
export const deleteIncident = (id)       => client.delete(`/incidents/${id}`).then(r => r.data);
```

- [ ] **Step 4: Add edit/delete UI to MyReportsScreen**

Replace the entire `mobile/src/screens/MyReportsScreen.jsx` with:

```jsx
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listMyIncidents, updateIncident, deleteIncident } from '../api/incidents';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

const CAT = {
  pothole:  { name: 'Bache',      color: '#EF4444' },
  crime:    { name: 'Policía',    color: '#3B82F6' },
  garbage:  { name: 'Basura',     color: '#6B7280' },
  accident: { name: 'Accidente',  color: '#F59E0B' },
  lighting: { name: 'Luminaria',  color: '#EAB308' },
  other:    { name: 'Otro',       color: '#8B5CF6' },
  flood:    { name: 'Inundación', color: '#60A5FA' },
};

function timeAgo(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso)) / 1000;
  if (diff < 60)    return 'hace un momento';
  if (diff < 3600)  return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  return `hace ${Math.floor(diff / 86400)} d`;
}

export default function MyReportsScreen() {
  const navigate = useNavigate();
  const { user }  = useAuth();
  const [reports, setReports]       = useState([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState('');
  const [menuOpen, setMenuOpen]     = useState(null);   // report id with open menu
  const [editTarget, setEditTarget] = useState(null);   // { id, description }
  const [editText, setEditText]     = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null); // report id to confirm delete
  const [saving, setSaving]         = useState(false);

  useEffect(() => {
    if (!user) { navigate('/login'); return; }
    listMyIncidents()
      .then(setReports)
      .catch(err => setError(err.message || 'Error al cargar reportes'))
      .finally(() => setLoading(false));
  }, [user, navigate]);

  const handleEdit = async () => {
    if (!editTarget) return;
    setSaving(true);
    try {
      const updated = await updateIncident(editTarget.id, { description: editText });
      setReports(prev => prev.map(r => r.id === editTarget.id ? { ...r, description: updated.description } : r));
      setEditTarget(null);
      toast.success('Reporte actualizado');
    } catch (err) {
      toast.error(err.response?.data?.error ?? 'Error al editar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteIncident(deleteTarget);
      setReports(prev => prev.filter(r => r.id !== deleteTarget));
      setDeleteTarget(null);
      toast.success('Reporte eliminado');
    } catch (err) {
      toast.error(err.response?.data?.error ?? 'Error al eliminar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090F] px-4 pt-7 pb-10">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/')} aria-label="Volver"
          className="w-9 h-9 rounded-xl bg-[#0E0E16] border border-[#1E1E2C] flex items-center justify-center text-[#52526E]">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6"/>
          </svg>
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-[#EDEDF0] leading-tight">Mis reportes</h1>
          <p className="text-xs text-[#52526E]">{user?.email}</p>
        </div>
      </div>

      {loading && (
        <div className="flex justify-center py-20">
          <span className="w-8 h-8 border-4 border-[#FF6900] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {error && <p className="text-red-400 text-sm text-center py-10">{error}</p>}

      {!loading && !error && reports.length === 0 && (
        <div className="flex flex-col items-center py-20 gap-3">
          <svg className="w-12 h-12 text-[#2A2A38]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25ZM6.75 12h.008v.008H6.75V12Zm0 3h.008v.008H6.75V15Zm0 3h.008v.008H6.75V18Z"/>
          </svg>
          <p className="text-[#3A3A50] text-sm font-semibold">No tienes reportes aún</p>
          <button onClick={() => navigate('/')} className="text-[#FF6900] text-sm font-bold mt-2">Crear primer reporte →</button>
        </div>
      )}

      {/* Close menu on backdrop tap */}
      {menuOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(null)} />
      )}

      <div className="flex flex-col gap-3">
        {reports.map(r => {
          const cat = CAT[r.type] || CAT.other;
          const firstPhoto = Array.isArray(r.media_urls) && r.media_urls.length > 0 ? r.media_urls[0] : null;
          const isPending = r.status === 'pending';
          return (
            <div key={r.id} className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl overflow-hidden relative">
              {firstPhoto && <img src={firstPhoto} alt="Foto del reporte" className="w-full h-32 object-cover" />}
              <div className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="px-3 py-1 rounded-full text-xs font-bold"
                    style={{ backgroundColor: cat.color + '20', color: cat.color }}>
                    {cat.name}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold px-2 py-1 rounded-lg ${
                      r.status === 'resolved' ? 'bg-green-900/30 text-green-400' : 'bg-amber-900/30 text-amber-400'
                    }`}>
                      {r.status === 'resolved' ? 'Resuelto' : 'Pendiente'}
                    </span>
                    {/* ··· menu — only for pending reports */}
                    {isPending && (
                      <div className="relative z-50">
                        <button onClick={() => setMenuOpen(menuOpen === r.id ? null : r.id)}
                          className="w-7 h-7 rounded-lg bg-[#1A1A26] flex items-center justify-center text-[#52526E]"
                          aria-label="Opciones">
                          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                            <circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>
                          </svg>
                        </button>
                        {menuOpen === r.id && (
                          <div className="absolute right-0 top-9 w-36 bg-[#0E0E16] border border-[#1E1E2C] rounded-2xl shadow-lg overflow-hidden z-50">
                            <button onClick={() => { setEditTarget(r); setEditText(r.description ?? ''); setMenuOpen(null); }}
                              className="w-full text-left px-4 py-3 text-sm text-[#EDEDF0] hover:bg-[#1A1A26]">
                              Editar
                            </button>
                            <button onClick={() => { setDeleteTarget(r.id); setMenuOpen(null); }}
                              className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-[#1A1A26]">
                              Eliminar
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#3A3A50] text-xs font-mono">{r.tracking_id}</span>
                  <span className="text-[#3A3A50] text-xs">{timeAgo(r.created_at)}</span>
                </div>
                {r.description && <p className="text-[#8888A0] text-sm mt-2 line-clamp-2">{r.description}</p>}
                <div className="flex gap-3 mt-3">
                  <span className="text-[#3A3A50] text-xs">👍 {r.upvotes ?? 0}</span>
                  <span className="text-[#3A3A50] text-xs">👎 {r.downvotes ?? 0}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit modal */}
      {editTarget && (
        <div className="fixed inset-0 z-[2000] bg-black/70 flex items-end justify-center px-4 pb-6">
          <div className="bg-[#0E0E16] border border-[#1E1E2C] rounded-3xl w-full max-w-sm p-6">
            <h3 className="text-lg font-extrabold text-[#EDEDF0] mb-1">Editar descripción</h3>
            <p className="text-[#52526E] text-xs mb-4 font-mono">{editTarget.tracking_id}</p>
            <textarea
              value={editText}
              onChange={e => setEditText(e.target.value)}
              maxLength={300}
              rows={4}
              className="w-full bg-[#09090F] border border-[#1A1A26] rounded-xl px-3 py-2.5 text-sm text-[#EDEDF0] resize-none focus:outline-none focus:border-[#FF6900] mb-1"
            />
            <p className="text-[#3A3A50] text-[10px] text-right mb-4">{editText.length}/300</p>
            <div className="flex gap-3">
              <button onClick={() => setEditTarget(null)} type="button"
                className="flex-1 h-12 rounded-2xl border border-[#1E1E2C] text-[#52526E] text-sm font-bold">
                Cancelar
              </button>
              <button onClick={handleEdit} disabled={saving} type="button"
                className="flex-1 h-12 rounded-2xl bg-[#FF6900] text-white text-sm font-bold disabled:opacity-50">
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[2000] bg-black/70 flex items-center justify-center px-6">
          <div className="bg-[#0E0E16] border border-[#1E1E2C] rounded-3xl w-full max-w-xs p-6 text-center">
            <div className="w-14 h-14 rounded-full bg-red-900/20 flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-red-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"/>
              </svg>
            </div>
            <h3 className="text-lg font-extrabold text-[#EDEDF0] mb-2">¿Eliminar reporte?</h3>
            <p className="text-[#52526E] text-sm mb-6">Esta acción no se puede deshacer.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteTarget(null)} type="button"
                className="flex-1 h-12 rounded-2xl border border-[#1E1E2C] text-[#52526E] text-sm font-bold">
                Cancelar
              </button>
              <button onClick={handleDelete} disabled={saving} type="button"
                className="flex-1 h-12 rounded-2xl bg-red-600 text-white text-sm font-bold disabled:opacity-50">
                {saving ? '...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 5: Verify in dev**

```bash
cd mobile && npm run dev
```

Log in and go to Mis Reportes. For any pending report:
1. ··· button appears in top-right of card
2. Tap ··· → dropdown shows "Editar" and "Eliminar"
3. Tap "Editar" → modal with textarea, current description pre-filled
4. Change text → tap "Guardar" → description updates inline, toast "Reporte actualizado"
5. Tap ··· → "Eliminar" → confirmation modal → "Eliminar" → report disappears from list, toast "Reporte eliminado"
6. Resolved reports have NO ··· button

- [ ] **Step 6: Build and deploy**

```bash
cd mobile && npm run build && python deploy.py
```

- [ ] **Step 7: Commit**

```bash
git add mobile/src/api/incidents.js mobile/src/screens/MyReportsScreen.jsx
git commit -m "feat(pwa): edit and delete own pending reports"
```

---

## Task 8: Incident Heatmap

**Files:**
- Modify: `mobile/src/screens/HomeScreen.jsx`

- [ ] **Step 1: Install leaflet.heat**

```bash
cd mobile && npm install leaflet.heat
```

- [ ] **Step 2: Add HeatmapLayer component to HomeScreen**

In `mobile/src/screens/HomeScreen.jsx`, add `import 'leaflet.heat';` after `import 'leaflet.markercluster';` (line 5).

After the existing `ClusteredMarkers` component definition and before `MapClickHandler`, add:

```jsx
function HeatmapLayer({ incidents }) {
  const map = useMap();
  useEffect(() => {
    const points = incidents.map(i => [i.lat, i.lng, 1]);
    const layer = L.heatLayer(points, { radius: 25, blur: 15, maxZoom: 17, gradient: { 0.4: '#3B82F6', 0.6: '#F59E0B', 1: '#EF4444' } });
    layer.addTo(map);
    return () => map.removeLayer(layer);
  }, [incidents, map]);
  return null;
}
```

- [ ] **Step 3: Add showHeatmap state and heatmap toggle button**

After the `activeFilters` state, add:

```jsx
  const [showHeatmap, setShowHeatmap] = useState(false);
```

In the JSX, after the `{/* Top-right actions */}` block, add the layers toggle button (top-left of map):

```jsx
      {/* Heatmap toggle */}
      <button onClick={() => setShowHeatmap(h => !h)} aria-label="Mapa de calor"
        className={`absolute top-16 left-4 z-[1000] w-10 h-10 rounded-xl border flex items-center justify-center shadow-md transition-colors ${
          showHeatmap
            ? 'bg-[#FF6900] border-[#FF6900] text-white'
            : 'bg-[#0E0E16] border-[#1E1E2C] text-[#52526E]'
        }`}>
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.362 5.214A8.252 8.252 0 0 1 12 21 8.25 8.25 0 0 1 6.038 7.047 8.287 8.287 0 0 0 9 9.601a8.983 8.983 0 0 1 3.361-6.387 8.21 8.21 0 0 0 3 1.576Z"/>
        </svg>
      </button>
```

- [ ] **Step 4: Add HeatmapLayer to MapContainer JSX**

Inside `<MapContainer>`, after `<ClusteredMarkers ... />` and before the pin marker, add:

```jsx
        {showHeatmap && <HeatmapLayer incidents={filteredIncidents} />}
```

- [ ] **Step 5: Verify in dev**

```bash
cd mobile && npm run dev
```

1. Tap the flame icon (top-left, below the guest banner area) → heatmap overlay appears, markers stay visible
2. Zoom in → heatmap intensity adjusts. Areas with many incidents glow orange/red.
3. Tap again → heatmap disappears
4. Filter chips still work — heatmap only shows filtered incidents

- [ ] **Step 6: Build and deploy**

```bash
cd mobile && npm run build && python deploy.py
```

- [ ] **Step 7: Commit**

```bash
git add mobile/src/screens/HomeScreen.jsx mobile/package.json
git commit -m "feat(pwa): incident heatmap overlay toggle"
```

---

## Task 9: Public Stats Screen

**Files:**
- Create: `mobile/src/screens/StatsScreen.jsx`
- Modify: `mobile/src/api/incidents.js`
- Modify: `mobile/src/App.jsx`
- Modify: `mobile/src/screens/HomeScreen.jsx`
- Server: new GET /stats route

- [ ] **Step 1: Add GET /stats route to server**

```python
import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('104.129.131.121', username='root', password='z!8pSsQ&7)CJ$1')

_, o, _ = c.exec_command('cat /opt/mejoracit/api/src/routes/mobile.js')
content = o.read().decode()

stats_route = """
// GET /api/mobile/stats  (public)
router.get('/stats', async (req, res) => {
  try {
    const [totals, byType, byWeek] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'resolved')::int AS resolved
        FROM incidents
        WHERE status NOT IN ('deleted')
      `),
      pool.query(`
        SELECT type, COUNT(*)::int AS count
        FROM incidents
        WHERE status NOT IN ('deleted')
        GROUP BY type
        ORDER BY count DESC
        LIMIT 6
      `),
      pool.query(`
        SELECT
          TO_CHAR(DATE_TRUNC('week', created_at), 'YYYY-MM-DD') AS week,
          COUNT(*)::int AS count
        FROM incidents
        WHERE status NOT IN ('deleted')
          AND created_at >= NOW() - INTERVAL '8 weeks'
        GROUP BY week
        ORDER BY week
      `),
    ]);
    const { total, resolved } = totals.rows[0];
    res.json({
      total,
      resolved,
      resolution_rate: total > 0 ? Math.round((resolved / total) * 100) : 0,
      by_type: byType.rows,
      by_week: byWeek.rows,
    });
  } catch (err) {
    console.error('[stats]', err.message);
    res.status(500).json({ error: 'Error interno' });
  }
});

"""

content = content.replace('module.exports = router;', stats_route + 'module.exports = router;')

sftp = c.open_sftp()
with sftp.open('/opt/mejoracit/api/src/routes/mobile.js', 'w') as f:
    f.write(content)
sftp.close()

_, o2, _ = c.exec_command('cd /opt/mejoracit && docker compose build api 2>&1 && docker compose up -d api 2>&1', timeout=300)
print(o2.read().decode()[-1000:])
c.close()
```

- [ ] **Step 2: Add fetchStats to incidents.js**

In `mobile/src/api/incidents.js`, add:

```js
export const fetchStats = () => client.get('/stats').then(r => r.data);
```

- [ ] **Step 3: Create StatsScreen**

Create `mobile/src/screens/StatsScreen.jsx`:

```jsx
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchStats } from '../api/incidents';

const CAT_NAMES = {
  pothole:  { name: 'Bache',     color: '#EF4444' },
  crime:    { name: 'Policía',   color: '#3B82F6' },
  garbage:  { name: 'Basura',    color: '#6B7280' },
  accident: { name: 'Accidente', color: '#F59E0B' },
  lighting: { name: 'Luminaria', color: '#EAB308' },
  other:    { name: 'Otro',      color: '#8B5CF6' },
  flood:    { name: 'Inundación',color: '#60A5FA' },
};

export default function StatsScreen() {
  const navigate = useNavigate();
  const [stats, setStats]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');

  useEffect(() => {
    fetchStats()
      .then(setStats)
      .catch(err => setError(err.message || 'Error al cargar estadísticas'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#09090F] px-4 pt-7 pb-10">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/')} aria-label="Volver"
          className="w-9 h-9 rounded-xl bg-[#0E0E16] border border-[#1E1E2C] flex items-center justify-center text-[#52526E]">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6"/>
          </svg>
        </button>
        <div>
          <h1 className="text-xl font-extrabold text-[#EDEDF0] leading-tight">Estadísticas</h1>
          <p className="text-xs text-[#52526E]">Actividad ciudadana en Puebla</p>
        </div>
      </div>

      {loading && (
        <div className="flex justify-center py-20">
          <span className="w-8 h-8 border-4 border-[#FF6900] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {error && <p className="text-red-400 text-sm text-center py-10">{error}</p>}

      {stats && (
        <div className="flex flex-col gap-4">
          {/* Top stats */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4">
              <p className="text-[#52526E] text-xs mb-1">Total reportes</p>
              <p className="text-3xl font-extrabold text-[#EDEDF0]">{stats.total.toLocaleString()}</p>
            </div>
            <div className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4">
              <p className="text-[#52526E] text-xs mb-1">Resueltos</p>
              <div className="flex items-end gap-2">
                <p className="text-3xl font-extrabold text-[#EDEDF0]">{stats.resolved.toLocaleString()}</p>
                <span className="text-green-400 text-sm font-bold mb-1">{stats.resolution_rate}%</span>
              </div>
            </div>
          </div>

          {/* Resolution bar */}
          <div className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4">
            <p className="text-[#52526E] text-xs mb-3">Tasa de resolución</p>
            <div className="w-full h-3 bg-[#1A1A26] rounded-full overflow-hidden">
              <div className="h-full rounded-full bg-[#FF6900] transition-all"
                style={{ width: `${stats.resolution_rate}%` }} />
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-[#3A3A50] text-[10px]">0%</span>
              <span className="text-[#3A3A50] text-[10px]">100%</span>
            </div>
          </div>

          {/* By type */}
          {stats.by_type.length > 0 && (
            <div className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4">
              <p className="text-[#52526E] text-xs mb-3">Por tipo</p>
              <div className="flex flex-col gap-2.5">
                {stats.by_type.map((t, i) => {
                  const cat = CAT_NAMES[t.type] || { name: t.type, color: '#8B5CF6' };
                  const pct = stats.total > 0 ? Math.round((t.count / stats.total) * 100) : 0;
                  return (
                    <div key={t.type}>
                      <div className="flex justify-between mb-1">
                        <span className="text-xs font-bold" style={{ color: cat.color }}>{cat.name}</span>
                        <span className="text-[#52526E] text-xs">{t.count} · {pct}%</span>
                      </div>
                      <div className="w-full h-2 bg-[#1A1A26] rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: cat.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Weekly sparkline */}
          {stats.by_week.length > 0 && (
            <div className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl p-4">
              <p className="text-[#52526E] text-xs mb-3">Reportes por semana (últimas 8 semanas)</p>
              <div className="flex items-end gap-1.5 h-20">
                {(() => {
                  const max = Math.max(...stats.by_week.map(w => w.count), 1);
                  return stats.by_week.map(w => (
                    <div key={w.week} className="flex-1 flex flex-col items-center gap-1">
                      <div className="w-full rounded-sm bg-[#FF6900]/70 transition-all"
                        style={{ height: `${Math.round((w.count / max) * 64)}px`, minHeight: '4px' }} />
                      <span className="text-[#3A3A50] text-[8px]">{w.week.slice(5)}</span>
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Add /stats route to App.jsx**

In `mobile/src/App.jsx`, add import:
```jsx
import StatsScreen from './screens/StatsScreen';
```

Add route before `<Route path="*"`:
```jsx
          <Route path="/stats" element={<StatsScreen />} />
```

- [ ] **Step 5: Add stats link button to HomeScreen**

In `mobile/src/screens/HomeScreen.jsx`, in the `{/* Top-right actions */}` block, add a stats button before the existing `{user && ...}` block:

```jsx
        <button onClick={() => navigate('/stats')} aria-label="Estadísticas"
          className="bg-[#0E0E16] border border-[#1E1E2C] text-[#52526E] p-2 rounded-xl">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z"/>
          </svg>
        </button>
```

- [ ] **Step 6: Verify in dev**

```bash
cd mobile && npm run dev
```

1. Tap the bar-chart icon in top-right → Stats screen loads
2. Total and resolved counts show with resolution bar
3. "Por tipo" shows bar chart per incident type
4. "Reportes por semana" sparkline shows last 8 weeks
5. Back arrow → returns to map

- [ ] **Step 7: Build and deploy**

```bash
cd mobile && npm run build && python deploy.py
```

- [ ] **Step 8: Commit**

```bash
git add mobile/src/screens/StatsScreen.jsx mobile/src/api/incidents.js mobile/src/App.jsx mobile/src/screens/HomeScreen.jsx
git commit -m "feat(pwa): public stats screen with resolution rate and weekly chart"
```

---

## Task 10: Offline Mode + Full Service Worker

**Files:**
- Modify: `mobile/vite.config.js`
- Modify/Replace: `mobile/src/sw.js` (was `mobile/public/sw.js` in Wave 2)
- Modify: `mobile/src/components/ReportSheet.jsx`
- Modify: `mobile/src/screens/HomeScreen.jsx`

**Note:** This task replaces the minimal `mobile/public/sw.js` from Wave 2 with a full Workbox-powered SW. After this task, the push handling from Wave 2 is handled by the new SW.

- [ ] **Step 1: Install vite-plugin-pwa and idb-keyval**

```bash
cd mobile && npm install -D vite-plugin-pwa workbox-precaching workbox-routing workbox-strategies workbox-cacheable-response workbox-expiration && npm install idb-keyval
```

- [ ] **Step 2: Update vite.config.js**

Replace the entire `mobile/vite.config.js` with:

```js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/app/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: {
        swSrc: 'src/sw.js',
        swDest: 'dist/sw.js',
        globDirectory: 'dist',
      },
      manifest: {
        name: 'MejoraCIT',
        short_name: 'MejoraCIT',
        description: 'Reporta problemas en tu ciudad',
        theme_color: '#FF6900',
        background_color: '#09090F',
        display: 'standalone',
        start_url: '/app/',
        scope: '/app/',
        icons: [
          { src: '/app/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/app/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
});
```

- [ ] **Step 3: Delete the old manual SW and create the full src/sw.js**

Delete `mobile/public/sw.js` (it will be replaced by the vite-plugin-pwa build output). Create `mobile/src/sw.js`:

```js
import { precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { get, set } from 'idb-keyval';

// Precache Vite build assets (app shell)
precacheAndRoute(self.__WB_MANIFEST);

// Cache CartoDB map tiles
registerRoute(
  ({ url }) => url.hostname.includes('cartocdn.com'),
  new CacheFirst({
    cacheName: 'map-tiles',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 500, maxAgeSeconds: 7 * 24 * 60 * 60 }),
    ],
  })
);

// Network-first for the public incidents list (stale-while-revalidate with 24h fallback)
registerRoute(
  ({ url }) => url.pathname.includes('/api/mobile/incidents') && !url.search.includes('my=true'),
  new NetworkFirst({
    cacheName: 'api-incidents',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxAgeSeconds: 24 * 60 * 60 }),
    ],
  })
);

// Push notification handler (Wave 2 functionality preserved)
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
  const target = event.notification.data?.url ?? '/app/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(wins => {
      const existing = wins.find(w => w.url.includes('/app/'));
      if (existing) { existing.focus(); return existing.navigate(target); }
      return clients.openWindow(target);
    })
  );
});

// Background sync — drain offline report outbox
self.addEventListener('sync', (event) => {
  if (event.tag === 'outbox-sync') {
    event.waitUntil(drainOutbox());
  }
});

async function drainOutbox() {
  const outbox = (await get('report-outbox')) ?? [];
  if (outbox.length === 0) return;

  const sent = [];
  for (const report of outbox) {
    const { _id, _token, ...payload } = report;
    try {
      const res = await fetch('/api/mobile/incidents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...((_token) ? { Authorization: `Bearer ${_token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) sent.push(_id);
    } catch {
      // keep in outbox
    }
  }

  const remaining = outbox.filter(r => !sent.includes(r._id));
  await set('report-outbox', remaining);

  if (sent.length > 0) {
    await self.registration.showNotification('MejoraCIT', {
      body: `${sent.length} reporte${sent.length > 1 ? 's' : ''} enviado${sent.length > 1 ? 's' : ''} ✓`,
      icon: '/app/icon-192.png',
    });
  }
}
```

- [ ] **Step 4: Add offline report queuing to ReportSheet**

In `mobile/src/components/ReportSheet.jsx`, add import at top:

```jsx
import { get as idbGet, set as idbSet } from 'idb-keyval';
```

Replace `handleSubmit`:

```jsx
  const handleSubmit = async () => {
    setLoading(true); setError('');
    try {
      let media_urls = [];
      if (photoFile) media_urls = [await uploadPhoto(photoFile)];

      if (!navigator.onLine) {
        // Queue for background sync
        const token = localStorage.getItem('token') ?? sessionStorage.getItem('token');
        const outbox = (await idbGet('report-outbox')) ?? [];
        outbox.push({
          _id: Date.now().toString(),
          _token: token,
          type: category.id,
          severity,
          description: description.trim() || undefined,
          lat,
          lng,
          media_urls,
        });
        await idbSet('report-outbox', outbox);

        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.ready;
          if ('sync' in reg) await reg.sync.register('outbox-sync').catch(() => {});
        }

        toast('Sin conexión — tu reporte se enviará automáticamente', { icon: '📶', duration: 5000 });
        handleClose();
        return;
      }

      const result = await createIncident({ type: category.id, severity, description: description.trim() || undefined, lat, lng, media_urls });
      toast.success(`¡Listo! Folio: ${result.tracking_id}`, { duration: 5000 });
      handleClose();
    } catch (err) {
      setError(err.response?.data?.error ?? err.message ?? 'Error al enviar. Intenta de nuevo.');
      setLoading(false);
    }
  };
```

**Note:** `localStorage.getItem('token')` — check how the token is stored in `mobile/src/context/AuthContext.jsx` and use the same key. Adjust if needed.

- [ ] **Step 5: Add offline banner to HomeScreen**

In `mobile/src/screens/HomeScreen.jsx`, add online state after existing state declarations:

```jsx
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const goOnline  = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online',  goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online',  goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);
```

In JSX, right after the opening `<div className="relative w-full h-screen ...">`, add:

```jsx
      {/* Offline banner */}
      {!isOnline && (
        <div className="absolute top-0 left-0 right-0 z-[2500] bg-amber-900/95 text-amber-200 text-xs font-semibold text-center py-2 px-4">
          Sin conexión — datos pueden no estar actualizados
        </div>
      )}
```

- [ ] **Step 6: Check AuthContext token key**

```bash
grep -n "localStorage\|sessionStorage\|token" mobile/src/context/AuthContext.jsx | head -20
```

If the token is stored under a different key (e.g., `'auth_token'`), update the `localStorage.getItem('token')` line in `ReportSheet.jsx` Step 4 to match.

- [ ] **Step 7: Remove the old manual public/sw.js**

```bash
rm mobile/public/sw.js
```

vite-plugin-pwa will now generate `dist/sw.js` and register it automatically at `/app/sw.js`.

- [ ] **Step 8: Verify offline build**

```bash
cd mobile && npm run build
```

Expected output includes a line like `dist/sw.js` in the build manifest. No errors.

```bash
cd mobile && npm run preview
```

Open `http://localhost:4173/app/`. In Chrome DevTools → Application → Service Workers: confirm the SW is registered. Go offline (Network tab → Offline). Reload — app still loads with cached data and "Sin conexión" banner.

- [ ] **Step 9: Deploy**

```bash
python deploy.py
```

- [ ] **Step 10: Commit**

```bash
git add mobile/vite.config.js mobile/src/sw.js mobile/src/components/ReportSheet.jsx mobile/src/screens/HomeScreen.jsx mobile/package.json
git commit -m "feat(pwa): offline mode with Workbox caching and background sync report queue"
```

---

## Self-Review

**Spec coverage:**
- ✅ Comments read-only for guests — Task 6 Step 4 (guest sees "Inicia sesión para comentar")
- ✅ Comments lazy-loaded on section open — Task 6 Step 4 (`useEffect` on `commentsOpen`)
- ✅ Comments reset on incident change — Task 6 Step 4 (`useEffect` on `sel?.id`)
- ✅ Edit description only (not type/location) — Task 7 Step 2 server route
- ✅ Delete is soft-delete (status = 'deleted') — Task 7 Step 2 server route
- ✅ Public query excludes 'deleted' — Task 7 Step 1
- ✅ Edit/delete only for pending — Task 7 Step 4 (`isPending` gate)
- ✅ Heatmap uses filteredIncidents — Task 8 Step 4
- ✅ Stats: total, resolved, resolution_rate, by_type, by_week — Task 9 Steps 1+3
- ✅ Offline banner — Task 10 Step 5
- ✅ Report queued in IndexedDB when offline — Task 10 Step 4
- ✅ Background sync drains outbox on reconnect — Task 10 Step 3 (sw.js sync handler)
- ✅ Workbox replaces minimal sw.js from Wave 2 — Task 10 Step 3/7
- ✅ Push handling preserved in new sw.js — Task 10 Step 3

**Placeholder scan:**
- Task 10 Step 6: "check AuthContext token key" — this is intentional. The exact key depends on the existing AuthContext implementation which the executor must verify. The step shows exactly how to check.

**Type consistency:**
- `listComments(sel.id)` — `sel.id` matches `incident_id` param in server route ✅
- `addComment(sel.id, commentText.trim())` → `client.post(\`/incidents/${id}/comments\`, { body })` → server reads `req.body.body` ✅
- `updateIncident(editTarget.id, { description: editText })` → server reads `req.body.description` ✅
- `deleteIncident(deleteTarget)` → `client.delete(\`/incidents/${id}\`)` ✅
- `fetchStats()` → `client.get('/stats')` → server `GET /stats` ✅
- `HeatmapLayer` receives `incidents` (same shape as `filteredIncidents` — array of `{lat, lng}`) ✅
- Outbox entry has `{ _id, _token, type, severity, description, lat, lng, media_urls }` — `drainOutbox` destructures `_id, _token` and spreads the rest into POST body which matches `/api/mobile/incidents` expected fields ✅
