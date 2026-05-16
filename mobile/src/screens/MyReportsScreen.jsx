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
  const [menuOpen, setMenuOpen]     = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [editText, setEditText]     = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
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
    <div className="min-h-screen bg-[#09090F] px-4 pb-10"
      style={{ paddingTop: 'max(28px, env(safe-area-inset-top))', paddingBottom: 'max(40px, env(safe-area-inset-bottom))' }}>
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

      {menuOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(null)} />
      )}

      <div className="flex flex-col gap-3">
        {reports.map(r => {
          const cat = CAT[r.type] || CAT.other;
          const firstPhoto = Array.isArray(r.media_urls) && r.media_urls.length > 0 ? r.media_urls[0] : null;
          const isPending = r.status === 'pending';
          return (
            <div key={r.id} className="bg-[#0E0E16] border border-[#1A1A26] rounded-2xl relative">
              {firstPhoto && <img src={firstPhoto} alt="Foto del reporte" className="w-full h-32 object-cover rounded-t-2xl" />}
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
