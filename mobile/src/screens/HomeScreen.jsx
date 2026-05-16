import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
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

const _iconCache = {};
const makeIcon = (color) => {
  if (!_iconCache[color]) {
    _iconCache[color] = L.divIcon({
      html: `<div style="width:32px;height:32px;border-radius:50%;background:${color};border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.5)"></div>`,
      className: '',
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
  }
  return _iconCache[color];
};

function MapClickHandler({ onMapClick }) {
  useMapEvents({ click: onMapClick });
  return null;
}

export default function HomeScreen() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [incidents, setIncidents] = useState([]);
  const [selected, setSelected]   = useState(null);
  const mapRef = useRef(null);
  const [votedIds, setVotedIds]   = useState(() => {
    try { return JSON.parse(localStorage.getItem('votedIds') || '[]'); } catch { return []; }
  });

  // Fetch incidents once on mount
  useEffect(() => {
    listIncidents().then(setIncidents).catch(console.error);
  }, []);

  // Fly to user location once when component mounts
  useEffect(() => {
    let mounted = true;
    navigator.geolocation?.getCurrentPosition(pos => {
      if (mounted) {
        mapRef.current?.flyTo([pos.coords.latitude, pos.coords.longitude], 15, { duration: 1 });
      }
    });
    return () => { mounted = false; };
  }, []);

  const flyToUser = () => {
    navigator.geolocation?.getCurrentPosition(pos => {
      mapRef.current?.flyTo([pos.coords.latitude, pos.coords.longitude], 15, { duration: 1 });
    });
  };

  const handleVote = async (id, voteType) => {
    if (votedIds.includes(id)) { alert('Ya participaste en este reporte.'); return; }
    try {
      const updated = await voteIncident(id, voteType);
      const next = [...votedIds, id];
      setVotedIds(next);
      localStorage.setItem('votedIds', JSON.stringify(next));
      setIncidents(prev => prev.map(i => i.id === id ? { ...i, ...updated } : i));
      setSelected(prev => prev?.id === id ? { ...prev, ...updated } : prev);
    } catch { alert('No se pudo registrar el voto.'); }
  };

  const sel      = selected;
  const cat      = sel ? (CAT[sel.type]     || CAT.other)  : null;
  const sev      = sel ? (SEV[sel.severity] || SEV.medium) : null;
  const hasVoted = sel ? votedIds.includes(sel.id)         : false;

  return (
    <div className="relative w-full h-screen bg-[#09090F]">
      <MapContainer
        center={[19.0413, -98.2062]}
        zoom={13}
        style={{ height: '100%', width: '100%' }}
        zoomControl={false}
        ref={mapRef}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          subdomains="abcd"
          maxZoom={19}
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
        onClick={() => navigate('/report')}
        className={`absolute right-4 z-[1000] w-16 h-16 rounded-full bg-[#FF6900] flex items-center justify-center shadow-[0_8px_24px_rgba(255,105,0,0.55)] active:scale-95 transition-transform ${sel ? 'bottom-72' : 'bottom-10'}`}
        aria-label="Nuevo reporte"
      >
        <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15"/>
        </svg>
      </button>

      {/* Locate button */}
      <button onClick={flyToUser} aria-label="Mi ubicación"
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
            <button onClick={() => setSelected(null)} aria-label="Cerrar"
              className="w-7 h-7 rounded-lg bg-[#1A1A26] flex items-center justify-center text-[#52526E]">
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
                aria-label={`${v.label}: ${v.count} votos`}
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
