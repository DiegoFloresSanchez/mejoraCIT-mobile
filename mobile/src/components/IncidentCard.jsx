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
      listComments(sel.id).then(setComments).catch(() => toast.error('No se pudieron cargar los comentarios.'));
    }
  }, [commentsOpen, sel?.id]);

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
    <div className="absolute left-3 right-3 z-[1000] bg-[#0E0E16] border border-[#1E1E2C] rounded-3xl shadow-[0_-8px_40px_rgba(0,0,0,0.6)] overflow-hidden max-h-[80vh] overflow-y-auto"
      style={{ bottom: 'max(24px, calc(env(safe-area-inset-bottom) + 12px))' }}>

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
