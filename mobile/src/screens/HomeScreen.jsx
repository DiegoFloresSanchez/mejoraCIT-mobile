import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import toast from 'react-hot-toast';
import { listIncidents, voteIncident } from '../api/incidents';
import { useAuth } from '../context/AuthContext';
import IncidentCard from '../components/IncidentCard';

const CAT = {
  pothole:  { name: 'Bache',      color: '#EF4444' },
  crime:    { name: 'Policía',    color: '#3B82F6' },
  garbage:  { name: 'Basura',     color: '#6B7280' },
  accident: { name: 'Accidente',  color: '#F59E0B' },
  lighting: { name: 'Luminaria',  color: '#EAB308' },
  other:    { name: 'Otro',       color: '#8B5CF6' },
  flood:    { name: 'Inundación', color: '#60A5FA' },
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
  const [bannerDismissed, setBannerDismissed] = useState(
    () => sessionStorage.getItem('bannerDismissed') === '1'
  );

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

  // SSE auto-refresh map when new incidents arrive
  useEffect(() => {
    const BASE = import.meta.env.VITE_API_BASE ?? '';
    const es = new EventSource(`${BASE}/api/sse`);
    es.onmessage = () => { listIncidents().then(setIncidents).catch(console.error); };
    es.onerror   = () => es.close();
    return () => es.close();
  }, []);

  const flyToUser = () => {
    navigator.geolocation?.getCurrentPosition(pos => {
      mapRef.current?.flyTo([pos.coords.latitude, pos.coords.longitude], 15, { duration: 1 });
    });
  };

  const handleVote = async (id, voteType) => {
    if (votedIds.includes(id)) {
      toast('Ya participaste en este reporte.', { icon: '👋' });
      return;
    }
    try {
      const updated = await voteIncident(id, voteType);
      const next = [...votedIds, id];
      setVotedIds(next);
      localStorage.setItem('votedIds', JSON.stringify(next));
      setIncidents(prev => prev.map(i => i.id === id ? { ...i, ...updated } : i));
      setSelected(prev => prev?.id === id ? { ...prev, ...updated } : prev);
      toast.success(voteType === 'up' ? '¡Confirmado, sigue ahí!' : 'Gracias por reportar');
    } catch {
      toast.error('No se pudo registrar el voto.');
    }
  };

  const hasVoted = selected ? votedIds.includes(selected.id) : false;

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

      {/* Guest banner */}
      {!user && !bannerDismissed && (
        <div className="absolute top-4 left-3 z-[1000] flex items-center gap-2 bg-[#0E0E16]/95 border border-[#1E1E2C] rounded-2xl px-3 py-2.5 max-w-[calc(100%-5rem)]">
          <svg className="w-4 h-4 text-[#52526E] shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"/>
          </svg>
          <span className="text-[#52526E] text-xs flex-1">Inicia sesión para rastrear tus reportes</span>
          <button onClick={() => { setBannerDismissed(true); sessionStorage.setItem('bannerDismissed', '1'); }}
            className="text-[#3A3A50] ml-1 shrink-0" aria-label="Cerrar aviso">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" d="M6 18 18 6M6 6l12 12"/></svg>
          </button>
        </div>
      )}

      {/* FAB + */}
      <button
        onClick={() => navigate('/report')}
        className={`absolute right-4 z-[1000] w-16 h-16 rounded-full bg-[#FF6900] flex items-center justify-center shadow-[0_8px_24px_rgba(255,105,0,0.55)] active:scale-95 transition-transform ${selected ? 'bottom-72' : 'bottom-10'}`}
        aria-label="Nuevo reporte"
      >
        <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15"/>
        </svg>
      </button>

      {/* Locate button */}
      <button onClick={flyToUser} aria-label="Mi ubicación"
        className={`absolute right-5 z-[1000] w-11 h-11 rounded-full bg-[#0E0E16] border border-[#1E1E2C] flex items-center justify-center shadow-md ${selected ? 'bottom-[22rem]' : 'bottom-[7rem]'}`}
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

      <IncidentCard
        incident={selected}
        hasVoted={hasVoted}
        onVote={handleVote}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
