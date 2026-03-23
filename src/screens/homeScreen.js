import React, { useState, useRef, useCallback, useEffect } from 'react';
import { StyleSheet, View, ActivityIndicator, Alert, TouchableOpacity, Text } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { Feather } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabaseClient';

/* ── Category + severity metadata ────────────────────────────────── */
const CAT = {
  pothole:  { name: 'Bache',      icon: 'alert-triangle', color: '#EF4444' },
  crime:    { name: 'Policía',    icon: 'shield',         color: '#3B82F6' },
  garbage:  { name: 'Basura',     icon: 'trash-2',        color: '#6B7280' },
  accident: { name: 'Accidente',  icon: 'alert-octagon',  color: '#F59E0B' },
  lighting: { name: 'Luminaria',  icon: 'zap',            color: '#EAB308' },
  other:    { name: 'Otro',       icon: 'alert-circle',   color: '#8B5CF6' },
  flood:    { name: 'Inundación', icon: 'droplet',        color: '#60A5FA' },
};

const SEV = {
  low:      { label: 'Bajo',    color: '#22C55E' },
  medium:   { label: 'Medio',   color: '#F59E0B' },
  high:     { label: 'Alto',    color: '#EF4444' },
  critical: { label: 'Crítico', color: '#8B5CF6' },
};

/* ── Custom map marker ────────────────────────────────────────────── */
const Pin = ({ type }) => {
  const m = CAT[type] || CAT.other;
  return (
    <View style={[pin.dot, { backgroundColor: m.color }]}>
      <Feather name={m.icon} size={11} color="#fff" />
    </View>
  );
};
const pin = StyleSheet.create({
  dot: {
    width: 34, height: 34, borderRadius: 17,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 2.5, borderColor: '#fff',
    shadowColor: '#000', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.45, shadowRadius: 6, elevation: 8,
  },
});

/* ── Main screen ──────────────────────────────────────────────────── */
export default function HomeScreen({ navigation }) {
  const [incidents, setIncidents]             = useState([]);
  const [loading, setLoading]                 = useState(true);
  const [userLocation, setUserLocation]       = useState(null);
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [votedIds, setVotedIds]               = useState([]);
  const mapRef = useRef(null);

  const getStorageKey = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    return user ? `@voted_user_${user.id}` : '@voted_guest';
  };

  useFocusEffect(useCallback(() => { fetchIncidents(); loadVotedIds(); }, []));

  const loadVotedIds = async () => {
    try {
      const key  = await getStorageKey();
      const saved = await AsyncStorage.getItem(key);
      setVotedIds(saved ? JSON.parse(saved) : []);
    } catch (e) { console.error("Error cargando votos locales:", e); }
  };

  const fetchIncidents = async () => {
    try {
      const { data, error } = await supabase.from('public_incidents').select('*');
      if (error) throw error;
      setIncidents(data || []);
    } catch (err) { console.error("Error:", err.message); }
    finally { setLoading(false); }
  };

  const handleVote = async (id, type) => {
    if (votedIds.includes(id)) {
      return Alert.alert("Aviso", "Ya participaste en este reporte con esta cuenta/dispositivo.");
    }
    try {
      const { error } = await supabase.rpc('vote_incident', { incident_id: id, vote_type: type });
      if (error) throw error;

      const key = await getStorageKey();
      const newVoted = [...votedIds, id];
      setVotedIds(newVoted);
      try { await AsyncStorage.setItem(key, JSON.stringify(newVoted)); }
      catch (e) { console.error("Error guardando voto local:", e); }

      const col = type === 'up' ? 'upvotes' : 'downvotes';
      setSelectedIncident(prev =>
        prev && prev.id === id ? { ...prev, [col]: (prev[col] || 0) + 1 } : prev
      );
      Alert.alert("¡Éxito!", "Voto sincronizado.");
      fetchIncidents();
    } catch { Alert.alert("Error", "No se pudo registrar el voto."); }
  };

  const goToMyLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const loc = await Location.getCurrentPositionAsync({});
      setUserLocation(loc.coords);
      mapRef.current?.animateToRegion({
        latitude: loc.coords.latitude, longitude: loc.coords.longitude,
        latitudeDelta: 0.01, longitudeDelta: 0.01,
      }, 1000);
    } catch (e) { console.log(e); }
  };

  useEffect(() => { goToMyLocation(); }, []);

  const sel     = selectedIncident;
  const hasVote = sel ? votedIds.includes(sel.id) : false;
  const catMeta = sel ? (CAT[sel.type] || CAT.other) : null;
  const sevMeta = sel ? (SEV[sel.severity] || SEV.medium) : null;

  return (
    <View style={s.root}>
      {loading && !userLocation
        ? <View style={s.center}><ActivityIndicator size="large" color="#FF6900" /></View>
        : (
          <MapView
            ref={mapRef}
            style={s.map}
            initialRegion={{
              latitude:  userLocation?.latitude  || 19.0413,
              longitude: userLocation?.longitude || -98.2062,
              latitudeDelta: 0.05, longitudeDelta: 0.05,
            }}
            showsUserLocation={true}
            onPress={() => setSelectedIncident(null)}
          >
            {incidents.map(inc => (
              <Marker
                key={inc.id}
                coordinate={{ latitude: inc.lat, longitude: inc.lng }}
                tracksViewChanges={false}
                onPress={e => { e.stopPropagation(); setSelectedIncident(inc); }}
              >
                <Pin type={inc.type} />
              </Marker>
            ))}
          </MapView>
        )
      }

      {/* ── Floating controls ── */}
      <TouchableOpacity
        style={[s.fab, sel && s.fabUp]}
        onPress={() => navigation.navigate('Report', {
          latitude:  userLocation?.latitude  || 19.04,
          longitude: userLocation?.longitude || -98.2,
        })}
      >
        <Feather name="plus" size={26} color="#fff" />
      </TouchableOpacity>

      <TouchableOpacity style={[s.locBtn, sel && s.locUp]} onPress={goToMyLocation}>
        <Feather name="crosshair" size={18} color="#FF6900" />
      </TouchableOpacity>

      {/* ── Detail card ── */}
      {sel && catMeta && (
        <View style={s.card}>
          {/* header */}
          <View style={s.cardTop}>
            <View style={[s.typePill, { backgroundColor: catMeta.color + '20' }]}>
              <Feather name={catMeta.icon} size={12} color={catMeta.color} />
              <Text style={[s.typeLabel, { color: catMeta.color }]}>{catMeta.name}</Text>
            </View>
            <View style={s.cardTopRight}>
              {sevMeta && (
                <View style={[s.sevPill, { backgroundColor: sevMeta.color + '20' }]}>
                  <Text style={[s.sevLabel, { color: sevMeta.color }]}>{sevMeta.label}</Text>
                </View>
              )}
              <TouchableOpacity onPress={() => setSelectedIncident(null)} style={s.closeBtn}>
                <Feather name="x" size={16} color="#52526E" />
              </TouchableOpacity>
            </View>
          </View>

          <Text style={s.desc} numberOfLines={2}>{sel.description}</Text>

          {/* divider */}
          <View style={s.divider} />

          {/* votes */}
          <View style={s.voteRow}>
            <TouchableOpacity
              style={[s.voteBtn, s.upBtn, hasVote && s.voteDisabled]}
              onPress={() => handleVote(sel.id, 'up')}
              disabled={hasVote}
            >
              <Feather name="thumbs-up" size={14} color={hasVote ? '#3A3A50' : '#22C55E'} />
              <Text style={[s.voteLbl, { color: hasVote ? '#3A3A50' : '#22C55E' }]}>
                Sigue · {sel.upvotes || 0}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[s.voteBtn, s.downBtn, hasVote && s.voteDisabled]}
              onPress={() => handleVote(sel.id, 'down')}
              disabled={hasVote}
            >
              <Feather name="thumbs-down" size={14} color={hasVote ? '#3A3A50' : '#EF4444'} />
              <Text style={[s.voteLbl, { color: hasVote ? '#3A3A50' : '#EF4444' }]}>
                Ya no · {sel.downvotes || 0}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#09090F' },
  map:    { width: '100%', height: '100%' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#09090F' },

  /* card */
  card: {
    position: 'absolute', bottom: 24, left: 14, right: 14,
    backgroundColor: '#0E0E16',
    borderRadius: 22, padding: 18,
    borderWidth: 1, borderColor: '#1E1E2C',
    shadowColor: '#000', shadowOffset: { width: 0, height: -8 }, shadowOpacity: 0.6, shadowRadius: 24,
    elevation: 20,
  },
  cardTop:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTopRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typePill:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20, gap: 5 },
  typeLabel:    { fontSize: 12, fontWeight: '700' },
  sevPill:      { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  sevLabel:     { fontSize: 10, fontWeight: '700' },
  closeBtn:     { width: 28, height: 28, borderRadius: 8, backgroundColor: '#1A1A26', justifyContent: 'center', alignItems: 'center' },
  desc:         { color: '#8888A0', fontSize: 14, lineHeight: 20, marginBottom: 14 },
  divider:      { height: 1, backgroundColor: '#1A1A26', marginBottom: 14 },

  voteRow:     { flexDirection: 'row', gap: 10 },
  voteBtn:     { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1, gap: 6 },
  upBtn:       { borderColor: '#22C55E30', backgroundColor: '#22C55E0E' },
  downBtn:     { borderColor: '#EF444430', backgroundColor: '#EF44440E' },
  voteDisabled:{ opacity: 0.38 },
  voteLbl:     { fontSize: 13, fontWeight: '700' },

  /* fab */
  fab: {
    position: 'absolute', bottom: 38, right: 18,
    width: 62, height: 62, borderRadius: 31,
    backgroundColor: '#FF6900',
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#FF6900', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.55, shadowRadius: 16,
    elevation: 16,
  },
  fabUp: { bottom: 210 },

  locBtn: {
    position: 'absolute', bottom: 120, right: 22,
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#0E0E16',
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#1E1E2C',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.35, shadowRadius: 4,
    elevation: 6,
  },
  locUp: { bottom: 290 },
});
