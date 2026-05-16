import { useState } from 'react';
import { createIncident } from '../api/incidents';
import { uploadPhoto }    from '../api/storage';
import toast              from 'react-hot-toast';
import { get as idbGet, set as idbSet } from 'idb-keyval';

// 'other' and 'flood' are valid backend types but not offered to citizens.
const CATEGORIES = [
  { id: 'pothole',  name: 'Bache',      color: '#EF4444', icon: '⚠️',  desc: 'Daño en vialidad o acera' },
  { id: 'crime',    name: 'Policía',    color: '#3B82F6', icon: '🛡️', desc: 'Situación de seguridad pública' },
  { id: 'garbage',  name: 'Basura',     color: '#6B7280', icon: '🗑️', desc: 'Residuos en vía pública' },
  { id: 'accident', name: 'Accidente',  color: '#F59E0B', icon: '🚨', desc: 'Accidente de tráfico' },
  { id: 'lighting', name: 'Luminaria',  color: '#EAB308', icon: '⚡', desc: 'Falla de alumbrado público' },
];

export default function ReportSheet({ isOpen, onClose, lat, lng, onPickLocation }) {
  const [step, setStep]         = useState(1);
  const [category, setCategory] = useState(null);
  const [photoFile, setPhoto]   = useState(null);
  const [preview, setPreview]   = useState(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
  const [severity, setSeverity] = useState('medium');
  const [description, setDescription] = useState('');

  const reset = () => { setStep(1); setCategory(null); setPhoto(null); setPreview(null); setError(''); setLoading(false); setSeverity('medium'); setDescription(''); };

  const handleClose = () => { reset(); onClose(); };

  const handlePhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreview(prev => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(file); });
    setPhoto(file);
  };

  const handleSubmit = async () => {
    setLoading(true); setError('');
    try {
      if (!navigator.onLine) {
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
          media_urls: [],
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

      let media_urls = [];
      if (photoFile) media_urls = [await uploadPhoto(photoFile)];

      const result = await createIncident({ type: category.id, severity, description: description.trim() || undefined, lat, lng, media_urls });
      toast.success(`¡Listo! Folio: ${result.tracking_id}`, { duration: 5000 });
      handleClose();
    } catch (err) {
      setError(err.response?.data?.error ?? err.message ?? 'Error al enviar. Intenta de nuevo.');
      setLoading(false);
    }
  };

  const usingFallback = !lat || (lat === 19.0413 && lng === -98.2062);

  return (
    <>
      {/* Backdrop — only visible when open */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[1500] bg-black/40"
          onClick={handleClose}
        />
      )}

      {/* Sheet */}
      <div
        className="fixed inset-x-0 bottom-0 z-[1600] bg-[#0E0E16] rounded-t-3xl transition-transform duration-300 ease-out"
        style={{ transform: isOpen ? 'translateY(0)' : 'translateY(100%)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Nuevo reporte"
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-[#2A2A38]" />
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-4 py-16">
            <span className="w-10 h-10 border-4 border-[#FF6900] border-t-transparent rounded-full animate-spin" />
            <p className="text-[#52526E] text-sm">Enviando reporte...</p>
          </div>
        ) : step === 1 ? (
          /* Step 1 — category grid */
          <div className="px-4 pt-2" style={{ paddingBottom: 'max(40px, env(safe-area-inset-bottom))' }}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-extrabold text-[#EDEDF0]">¿Qué está pasando?</h2>
              <button onClick={handleClose} className="w-8 h-8 rounded-xl bg-[#1A1A26] flex items-center justify-center text-[#52526E]" aria-label="Cerrar">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" d="M6 18 18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {CATEGORIES.map(cat => (
                <button key={cat.id} onClick={() => { setCategory(cat); setStep(2); }} type="button"
                  className="flex flex-col items-center gap-2 bg-[#09090F] border border-[#1A1A26] rounded-2xl py-4 px-2 active:scale-95 transition-transform">
                  <div className="w-12 h-12 rounded-full flex items-center justify-center text-2xl"
                    style={{ backgroundColor: cat.color + '18' }}>
                    {cat.icon}
                  </div>
                  <span className="text-[#EDEDF0] text-xs font-bold text-center leading-tight">{cat.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Step 2 — confirm + photo */
          <div className="px-4 pt-2 overflow-y-auto max-h-[85vh]" style={{ paddingBottom: 'max(40px, env(safe-area-inset-bottom))' }}>
            <div className="flex items-center gap-2 mb-4">
              <button onClick={() => { setStep(1); setPhoto(null); setPreview(null); }}
                className="w-8 h-8 rounded-xl bg-[#1A1A26] flex items-center justify-center text-[#52526E]" aria-label="Atrás">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6"/></svg>
              </button>
              <h2 className="text-xl font-extrabold text-[#EDEDF0] flex-1">Confirmar reporte</h2>
              <button onClick={handleClose} className="w-8 h-8 rounded-xl bg-[#1A1A26] flex items-center justify-center text-[#52526E]" aria-label="Cerrar">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" d="M6 18 18 6M6 6l12 12"/></svg>
              </button>
            </div>

            {/* Category badge */}
            <div className="flex items-center gap-3 bg-[#09090F] border rounded-2xl p-3 mb-4 overflow-hidden relative"
              style={{ borderColor: category.color + '40' }}>
              <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl" style={{ backgroundColor: category.color }} />
              <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
                style={{ backgroundColor: category.color + '18' }}>
                {category.icon}
              </div>
              <div>
                <p className="text-[#EDEDF0] font-bold text-sm">{category.name}</p>
                <p className="text-[#52526E] text-xs">{category.desc}</p>
              </div>
            </div>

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

            {/* Location */}
            <div className="flex items-center justify-between mb-4 bg-[#09090F] border border-[#1A1A26] rounded-xl px-3 py-2.5">
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-[#52526E] shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"/>
                </svg>
                <span className="text-[#52526E] text-xs">
                  {usingFallback ? 'Centro de Puebla (sin GPS)' : `${lat?.toFixed(4)}, ${lng?.toFixed(4)}`}
                </span>
              </div>
              <button onClick={onPickLocation}
                className="text-[#FF6900] text-xs font-bold" type="button">
                Cambiar
              </button>
            </div>
            {usingFallback && (
              <p className="text-[#F59E0B] text-xs mb-4 px-1">
                ⚠ No se detectó tu GPS. Toca "Cambiar" para fijar la ubicación en el mapa.
              </p>
            )}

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

            {/* Photo */}
            <p className="text-[10px] font-bold tracking-widest text-[#3A3A50] uppercase mb-2">Fotografía (opcional)</p>
            {preview ? (
              <div className="mb-4">
                <img src={preview} alt="Vista previa" className="w-full h-44 object-cover rounded-2xl mb-2" />
                <label className="flex items-center justify-center gap-2 text-[#52526E] text-sm font-semibold py-2 cursor-pointer">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"/></svg>
                  Cambiar foto
                  <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" aria-label="Cambiar foto" />
                </label>
              </div>
            ) : (
              <label className="w-full border border-dashed border-[#1E1E2C] rounded-2xl bg-[#09090F] flex flex-col items-center py-8 mb-4 cursor-pointer">
                <svg className="w-7 h-7 text-[#3A3A50] mb-2" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z"/>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z"/>
                </svg>
                <p className="text-[#3A3A50] font-bold text-sm">Agregar foto</p>
                <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" aria-label="Agregar foto del incidente" />
              </label>
            )}

            {error && <p className="text-red-400 text-sm mb-4" role="alert">{error}</p>}

            <button onClick={handleSubmit} type="button"
              className="w-full h-14 bg-[#FF6900] rounded-2xl flex items-center justify-center gap-2 font-bold text-white text-base shadow-[0_6px_24px_rgba(255,105,0,0.4)] active:scale-[0.98] transition-transform">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path d="M22 2 11 13"/><path d="M22 2 15 22 11 13 2 9l20-7z"/>
              </svg>
              Enviar reporte
            </button>
          </div>
        )}
      </div>
    </>
  );
}
