import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet.heat';
import toast from 'react-hot-toast';
import { listIncidents, voteIncident } from '../api/incidents';
import { useAuth } from '../context/AuthContext';
import IncidentCard from '../components/IncidentCard';
import ReportSheet  from '../components/ReportSheet';
import OnboardingOverlay from '../components/OnboardingOverlay';
import usePWAInstall from '../hooks/usePWAInstall';
import { subscribeToPush } from '../hooks/usePushNotifications';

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

function ClusteredMarkers({ incidents, onSelect, pickingLocation }) {
  const map = useMap();

  useEffect(() => {
    const cluster = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 50,
      iconCreateFunction: (c) => L.divIcon({
        html: `<div style="width:36px;height:36px;border-radius:50%;background:#FF6900;display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;font-weight:bold;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.5)">${c.getChildCount()}</div>`,
        className: '',
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      }),
    });

    incidents.forEach(inc => {
      const marker = L.marker([inc.lat, inc.lng], {
        icon: makeIcon((CAT[inc.type] || CAT.other).color),
      });
      marker.on('click', (e) => {
        e.originalEvent.stopPropagation();
        if (!pickingLocation) onSelect(inc);
      });
      cluster.addLayer(marker);
    });

    map.addLayer(cluster);
    return () => { map.removeLayer(cluster); };
  }, [incidents, map, onSelect, pickingLocation]);

  return null;
}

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

// pickingLocation: when true, next map click sets the report pin
function MapClickHandler({ onMapClick, onPickPin, pickingLocation }) {
  useMapEvents({
    click: (e) => {
      if (pickingLocation) {
        onPickPin(e.latlng.lat, e.latlng.lng);
      } else {
        onMapClick();
      }
    },
  });
  return null;
}

// Temporary pin marker shown while picking location
const PIN_ICON = L.divIcon({
  html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#FF6900;border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.5);transform:rotate(-45deg)"></div>`,
  className: '',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

export default function HomeScreen() {
  const navigate  = useNavigate();
  const { user, logout } = useAuth();
  const [incidents, setIncidents] = useState([]);
  const [selected, setSelected]   = useState(null);
  const mapRef = useRef(null);
  const [votedIds, setVotedIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem('votedIds') || '[]'); } catch { return []; }
  });
  const [bannerDismissed, setBannerDismissed] = useState(
    () => sessionStorage.getItem('bannerDismissed') === '1'
  );

  // Report sheet state
  const [sheetOpen, setSheetOpen]             = useState(false);
  const [reportLat, setReportLat]             = useState(null);
  const [reportLng, setReportLng]             = useState(null);
  const [pickingLocation, setPickingLocation] = useState(false);
  const [activeFilters, setActiveFilters] = useState(
    () => new Set(['pothole', 'crime', 'garbage', 'accident', 'lighting', 'other', 'flood'])
  );
  const [showHeatmap, setShowHeatmap] = useState(false);
  const { showBanner: showInstallBanner, install: installPWA, dismiss: dismissInstall } = usePWAInstall();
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

  useEffect(() => {
    listIncidents().then(setIncidents).catch(console.error);
  }, []);

  useEffect(() => {
    let mounted = true;
    navigator.geolocation?.getCurrentPosition(pos => {
      if (mounted) mapRef.current?.flyTo([pos.coords.latitude, pos.coords.longitude], 15, { duration: 1 });
    });
    return () => { mounted = false; };
  }, []);

  // Force Leaflet to recalculate tile grid after mount and on resize/orientation change.
  // Without this, the map measures 0px height when loaded from SW cache and goes black.
  useEffect(() => {
    const invalidate = () => mapRef.current?.invalidateSize();
    const timer = setTimeout(invalidate, 200);
    window.addEventListener('resize', invalidate);
    window.addEventListener('orientationchange', invalidate);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('orientationchange', invalidate);
    };
  }, []);

  useEffect(() => {
    const BASE = import.meta.env.VITE_API_BASE ?? '';
    const es = new EventSource(`${BASE}/api/sse`);
    es.onmessage = () => { listIncidents().then(setIncidents).catch(console.error); };
    es.onerror   = () => es.close();
    return () => es.close();
  }, []);

  useEffect(() => {
    if (!user) return;
    subscribeToPush().catch(console.error);
  }, [user]);

  const flyToUser = () => {
    navigator.geolocation?.getCurrentPosition(pos => {
      mapRef.current?.flyTo([pos.coords.latitude, pos.coords.longitude], 15, { duration: 1 });
    });
  };

  const openSheet = () => {
    navigator.geolocation?.getCurrentPosition(
      pos => { setReportLat(pos.coords.latitude); setReportLng(pos.coords.longitude); },
      ()  => { setReportLat(19.0413); setReportLng(-98.2062); }
    );
    setSheetOpen(true);
    setSelected(null);
  };

  const handleVote = async (id, voteType) => {
    if (votedIds.includes(id)) { toast('Ya participaste en este reporte.', { icon: '👋' }); return; }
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
  const filteredIncidents = incidents.filter(i => activeFilters.has(i.type));

  // When user taps "Cambiar" in the sheet, enter picking mode
  const handlePickLocation = () => {
    setPickingLocation(true);
    setSheetOpen(false); // hide sheet temporarily
    toast('Toca el mapa para ubicar el reporte', { icon: '📍', duration: 4000 });
  };

  const handlePinPicked = (lat, lng) => {
    setReportLat(lat);
    setReportLng(lng);
    setPickingLocation(false);
    setSheetOpen(true);
  };

  return (
    <div className="relative w-full bg-[#09090F]" style={{ height: '100dvh' }}>
      {/* Offline banner */}
      {!isOnline && (
        <div className="absolute top-0 left-0 right-0 z-[2500] bg-amber-900/95 text-amber-200 text-xs font-semibold text-center py-2 px-4">
          Sin conexión — datos pueden no estar actualizados
        </div>
      )}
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
        <MapClickHandler
          onMapClick={() => setSelected(null)}
          onPickPin={handlePinPicked}
          pickingLocation={pickingLocation}
        />
        <ClusteredMarkers
          incidents={filteredIncidents}
          onSelect={setSelected}
          pickingLocation={pickingLocation}
        />
        {showHeatmap && <HeatmapLayer incidents={filteredIncidents} />}
        {/* Pin shown while picking report location */}
        {pickingLocation && reportLat && (
          <Marker position={[reportLat, reportLng]} icon={PIN_ICON} />
        )}
      </MapContainer>

      {/* Unified top bar */}
      <div
        className="absolute top-0 left-0 right-0 z-[1000] flex items-center gap-2 px-3 pb-2"
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
      >
        {/* Guest banner — flex-1 so it fills space without overlapping buttons */}
        {!user && !bannerDismissed ? (
          <div className="flex items-center gap-2 bg-[#0E0E16]/95 border border-[#1E1E2C] rounded-2xl px-3 py-2 flex-1 min-w-0">
            <svg className="w-4 h-4 text-[#52526E] shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"/>
            </svg>
            <span className="text-[#52526E] text-xs flex-1 truncate">Inicia sesión para rastrear tus reportes</span>
            <button onClick={() => { setBannerDismissed(true); sessionStorage.setItem('bannerDismissed', '1'); }}
              className="text-[#3A3A50] ml-1 shrink-0" aria-label="Cerrar aviso">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" d="M6 18 18 6M6 6l12 12"/></svg>
            </button>
          </div>
        ) : (
          <div className="flex-1" />
        )}
        {/* Action buttons — always on the right, never wrap */}
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={() => navigate('/stats')} aria-label="Estadísticas"
            className="bg-[#0E0E16] border border-[#1E1E2C] text-[#52526E] p-2 rounded-xl">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z"/>
            </svg>
          </button>
          {user && (
            <button onClick={() => navigate('/my-reports')} aria-label="Mis reportes"
              className="bg-[#0E0E16] border border-[#1E1E2C] text-[#52526E] p-2 rounded-xl">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25ZM6.75 12h.008v.008H6.75V12Zm0 3h.008v.008H6.75V15Zm0 3h.008v.008H6.75V18Z"/>
              </svg>
            </button>
          )}
          {user
            ? <button onClick={logout} className="bg-[#0E0E16] border border-[#1E1E2C] text-[#52526E] text-xs font-semibold px-3 py-2 rounded-xl">Salir</button>
            : <button onClick={() => navigate('/login')} className="bg-[#FF6900] text-white text-xs font-bold px-4 py-2 rounded-xl shadow-[0_4px_12px_rgba(255,105,0,0.4)]">Ingresar</button>
          }
        </div>
      </div>

      {/* Heatmap toggle */}
      <button onClick={() => setShowHeatmap(h => !h)} aria-label="Mapa de calor"
        className={`absolute top-20 left-4 z-[1000] w-10 h-10 rounded-xl border flex items-center justify-center shadow-md transition-colors ${
          showHeatmap
            ? 'bg-[#FF6900] border-[#FF6900] text-white'
            : 'bg-[#0E0E16] border-[#1E1E2C] text-[#52526E]'
        }`}>
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.362 5.214A8.252 8.252 0 0 1 12 21 8.25 8.25 0 0 1 6.038 7.047 8.287 8.287 0 0 0 9 9.601a8.983 8.983 0 0 1 3.361-6.387 8.21 8.21 0 0 0 3 1.576Z"/>
        </svg>
      </button>

      {/* Picking-location hint strip */}
      {pickingLocation && (
        <div className="absolute bottom-10 left-3 right-3 z-[1000] flex items-center gap-3 bg-[#FF6900] rounded-2xl px-4 py-3 shadow-[0_8px_24px_rgba(255,105,0,0.4)]">
          <svg className="w-5 h-5 text-white shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"/></svg>
          <span className="text-white text-sm font-bold flex-1">Toca el mapa para ubicar el reporte</span>
          <button onClick={() => { setPickingLocation(false); setSheetOpen(true); }}
            className="text-white/70 text-xs font-semibold" type="button">Cancelar</button>
        </div>
      )}

      {/* Filter chips */}
      {!pickingLocation && !sheetOpen && !selected && (
        <div className="absolute left-0 right-0 z-[1000] px-3" style={{ bottom: 'max(96px, calc(env(safe-area-inset-bottom) + 80px))' }}>
          <div className="flex gap-2 overflow-x-auto pb-1 pr-20" style={{ scrollbarWidth: 'none' }}>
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

      {/* PWA install banner */}
      {showInstallBanner && !sheetOpen && !selected && !pickingLocation && (
        <div className="absolute bottom-[13.5rem] left-3 right-3 z-[1000] flex items-center gap-3 bg-[#0E0E16] border border-[#1E1E2C] rounded-2xl px-4 py-3 shadow-[0_4px_20px_rgba(0,0,0,0.5)]">
          <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0">
            <img src="/icons/icon-192.png" alt="MejoraCIT" className="w-full h-full object-cover" />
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

      {/* FAB */}
      {!pickingLocation && (
        <button
          onClick={openSheet}
          className="absolute right-4 z-[1000] w-16 h-16 rounded-full bg-[#FF6900] flex items-center justify-center shadow-[0_8px_24px_rgba(255,105,0,0.55)] active:scale-95 transition-transform"
          style={{ bottom: selected ? '18rem' : 'max(40px, calc(env(safe-area-inset-bottom) + 24px))' }}
          aria-label="Nuevo reporte"
        >
          <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15"/>
          </svg>
        </button>
      )}

      {/* Locate button */}
      {!pickingLocation && (
        <button onClick={flyToUser} aria-label="Mi ubicación"
          className="absolute right-5 z-[1000] w-11 h-11 rounded-full bg-[#0E0E16] border border-[#1E1E2C] flex items-center justify-center shadow-md"
          style={{ bottom: selected ? '22rem' : 'max(152px, calc(env(safe-area-inset-bottom) + 136px))' }}
        >
          <svg className="w-5 h-5 text-[#FF6900]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>
          </svg>
        </button>
      )}


      {!sheetOpen && !pickingLocation && (
        <IncidentCard
          incident={selected}
          hasVoted={hasVoted}
          onVote={handleVote}
          onClose={() => setSelected(null)}
        />
      )}

      <ReportSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        lat={reportLat}
        lng={reportLng}
        onPickLocation={handlePickLocation}
      />
      <OnboardingOverlay />
    </div>
  );
}
