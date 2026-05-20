import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createIncident } from '../api/incidents';
import { uploadPhoto } from '../api/storage';

// 'other' and 'flood' are valid backend types but intentionally not offered in the mobile UI.
// They can appear on the map (from admin entries) but citizens cannot create them here.
const CATEGORIES = [
  { id: 'pothole',  name: 'Bache',      color: '#EF4444', desc: 'Daño en vialidad o acera',       icon: '⚠️' },
  { id: 'crime',    name: 'Policía',    color: '#3B82F6', desc: 'Situación de seguridad pública',  icon: '🛡️' },
  { id: 'garbage',  name: 'Basura',     color: '#6B7280', desc: 'Residuos en vía pública',         icon: '🗑️' },
  { id: 'accident', name: 'Accidente',  color: '#F59E0B', desc: 'Accidente de tráfico',            icon: '🚨' },
  { id: 'lighting', name: 'Luminaria',  color: '#EAB308', desc: 'Falla de alumbrado público',      icon: '⚡' },
];

function BackBtn({ label, onClick }) {
  return (
    <button onClick={onClick} type="button" className="flex items-center gap-2 text-[#52526E] text-sm mb-6">
      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6"/>
      </svg>
      {label}
    </button>
  );
}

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
  const [success, setSuccess]     = useState(null); // { folio: 'MC-XXXX' }
  const usingFallbackLocation = !state?.lat;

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
      const result = await createIncident({ type: category.id, lat, lng, media_urls });
      setSuccess({ folio: result.tracking_id });
    } catch (err) {
      setError(err.response?.data?.error ?? err.message ?? 'Error al enviar. Intenta de nuevo.');
      setLoading(false);
    }
  };

  if (loading) return (
    <div className="min-h-screen bg-[#09090F] flex flex-col items-center justify-center gap-4">
      <span className="w-10 h-10 border-4 border-[#FF6900] border-t-transparent rounded-full animate-spin" />
      <p className="text-[#52526E] text-sm">Enviando reporte...</p>
    </div>
  );

  if (success) return (
    <div className="min-h-screen bg-[#09090F] flex flex-col items-center justify-center gap-5 px-6">
      <div className="w-20 h-20 rounded-full bg-[#FF6900]/10 flex items-center justify-center">
        <svg className="w-10 h-10 text-[#FF6900]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5"/>
        </svg>
      </div>
      <div className="text-center">
        <h2 className="text-2xl font-extrabold text-[#EDEDF0] mb-2">¡Reporte enviado!</h2>
        <p className="text-[#52526E] text-sm mb-1">Tu reporte ha sido registrado con el folio:</p>
        <p className="text-[#FF6900] font-mono font-bold text-xl tracking-widest">{success.folio}</p>
      </div>
      <button onClick={() => navigate('/')} type="button"
        className="w-full max-w-xs h-14 bg-[#FF6900] rounded-2xl font-bold text-white text-base shadow-[0_6px_24px_rgba(255,105,0,0.4)] active:scale-[0.98] transition-transform">
        Volver al mapa
      </button>
    </div>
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
      {usingFallbackLocation && (
        <div className="flex items-start gap-2 bg-[#1C1A0E] border border-[#3A2E00] rounded-xl px-3 py-2 mb-3">
          <svg className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          </svg>
          <p className="text-[#F59E0B] text-xs leading-4">Ubicación no disponible. El reporte se registrará en el centro de Puebla.</p>
        </div>
      )}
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
          <img src={photoPreview} alt="Vista previa de la fotografía" className="w-full h-52 object-cover rounded-2xl mb-3" />
          <label className="flex items-center justify-center gap-2 text-[#52526E] text-sm font-semibold py-2 cursor-pointer mb-4">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"/></svg>
            Cambiar foto
            <input type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" aria-label="Cambiar fotografía" />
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
          <input type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" aria-label="Agregar fotografía del incidente" />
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
  );
}
