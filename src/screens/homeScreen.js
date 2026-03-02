import React, { useState, useRef, useCallback, useEffect } from 'react';
import { 
  StyleSheet, View, ActivityIndicator, Alert, 
  TouchableOpacity, Platform, Text 
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons'; 
import * as Location from 'expo-location'; 
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage'; 
import { supabase } from '../supabaseClient'; 

export default function HomeScreen({ navigation }) {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState(null);
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [votedIds, setVotedIds] = useState([]);
  
  const mapRef = useRef(null);

  // 1. FUNCIÓN PARA OBTENER LA LLAVE CORRECTA SEGÚN LA SESIÓN
  const getStorageKey = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    // Si hay usuario, la llave es única por ID. Si no, es para el invitado.
    return user ? `@voted_user_${user.id}` : '@voted_guest';
  };

  useFocusEffect(
    useCallback(() => {
      fetchIncidents();
      loadVotedIds();
    }, [])
  );

  const loadVotedIds = async () => {
    try {
      const key = await getStorageKey();
      const saved = await AsyncStorage.getItem(key);
      setVotedIds(saved ? JSON.parse(saved) : []);
    } catch (e) { 
      console.error("Error cargando votos locales:", e); 
    }
  };

  const fetchIncidents = async () => {
    try {
      const { data, error } = await supabase.from('public_incidents').select('*');
      if (error) throw error;
      setIncidents(data || []);
    } catch (err) {
      console.error("Error:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVote = async (id, currentCount, type) => {
    // Verificamos en la lista filtrada por sesión
    if (votedIds.includes(id)) {
      return Alert.alert("Aviso", "Ya participaste en este reporte con esta cuenta/dispositivo.");
    }

    try {
      const column = type === 'up' ? 'upvotes' : 'downvotes';
      const newValue = (currentCount || 0) + 1;

      // Actualizamos en Supabase
      const { error } = await supabase
        .from('incidents')
        .update({ [column]: newValue })
        .eq('id', id);

      if (error) throw error;

      // 2. GUARDADO DINÁMICO: Guardamos en la llave que corresponde
      const key = await getStorageKey();
      const newVoted = [...votedIds, id];
      setVotedIds(newVoted);
      await AsyncStorage.setItem(key, JSON.stringify(newVoted));
      
      // Actualizamos UI al instante
      setSelectedIncident({ ...selectedIncident, [column]: newValue });

      Alert.alert("¡Éxito!", "Voto sincronizado.");
      fetchIncidents();
    } catch (e) { 
      Alert.alert("Error", "No se pudo registrar el voto."); 
    }
  };

  const goToMyLocation = async () => {
    try {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      let location = await Location.getCurrentPositionAsync({});
      setUserLocation(location.coords);
      mapRef.current?.animateToRegion({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      }, 1000);
    } catch (e) { console.log(e); }
  };

  useEffect(() => { goToMyLocation(); }, []);

  return (
    <View style={styles.container}>
      {loading && !userLocation ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#4A90E2" /></View>
      ) : (
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={{
            latitude: userLocation?.latitude || 19.0413,
            longitude: userLocation?.longitude || -98.2062,
            latitudeDelta: 0.05, longitudeDelta: 0.05,
          }}
          showsUserLocation={true}
          onPress={() => setSelectedIncident(null)}
        >
          {incidents
            .filter(inc => (inc.downvotes || 0) <= 3) 
            .map((incident) => (
              <Marker
                key={incident.id}
                coordinate={{ latitude: incident.lat, longitude: incident.lng }}
                pinColor={incident.severity === 'high' ? 'red' : 'orange'}
                onPress={(e) => { e.stopPropagation(); setSelectedIncident(incident); }}
              />
            ))}
        </MapView>
      )}

      {selectedIncident && (
        <View style={styles.detailContainer}>
          <Text style={styles.detailTitle}>{selectedIncident.type.toUpperCase()}</Text>
          <Text style={styles.detailDescription}>{selectedIncident.description}</Text>
          <View style={styles.voteRow}>
            <TouchableOpacity 
              style={[styles.voteButton, { backgroundColor: '#2ecc71' }, votedIds.includes(selectedIncident.id) && { opacity: 0.5 }]} 
              onPress={() => handleVote(selectedIncident.id, selectedIncident.upvotes, 'up')}
              disabled={votedIds.includes(selectedIncident.id)}
            >
              <Ionicons name="thumbs-up" size={18} color="white" />
              <Text style={styles.voteText}>Sigue ({selectedIncident.upvotes || 0})</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.voteButton, { backgroundColor: '#e74c3c' }, votedIds.includes(selectedIncident.id) && { opacity: 0.5 }]} 
              onPress={() => handleVote(selectedIncident.id, selectedIncident.downvotes, 'down')}
              disabled={votedIds.includes(selectedIncident.id)}
            >
              <Ionicons name="trash" size={18} color="white" />
              <Text style={styles.voteText}>Ya no ({selectedIncident.downvotes || 0})</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <TouchableOpacity 
        style={[styles.fab, selectedIncident ? { bottom: 220 } : {}]} 
        onPress={() => navigation.navigate('Report', { latitude: userLocation?.latitude || 19.04, longitude: userLocation?.longitude || -98.2 })}
      >
        <Ionicons name="add" size={40} color="white" />
      </TouchableOpacity>

      <TouchableOpacity style={[styles.locationButton, selectedIncident ? { bottom: 310 } : {}]} onPress={goToMyLocation}>
        <Ionicons name="locate" size={30} color="#4A90E2" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { width: '100%', height: '100%' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  fab: { position: 'absolute', bottom: 40, right: 20, backgroundColor: '#4A90E2', width: 70, height: 70, borderRadius: 35, justifyContent: 'center', alignItems: 'center', elevation: 8 },
  locationButton: { position: 'absolute', bottom: 130, right: 25, backgroundColor: 'white', padding: 10, borderRadius: 50, elevation: 5 },
  detailContainer: { position: 'absolute', bottom: 30, left: 15, right: 15, backgroundColor: 'white', borderRadius: 20, padding: 20, elevation: 10 },
  detailTitle: { fontSize: 18, fontWeight: 'bold', color: '#2c3e50', marginBottom: 5 },
  detailDescription: { fontSize: 14, color: '#7f8c8d', marginBottom: 15 },
  voteRow: { flexDirection: 'row', justifyContent: 'space-between' },
  voteButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 10, borderRadius: 12, width: '48%' },
  voteText: { color: 'white', fontWeight: 'bold', marginLeft: 8, fontSize: 13 }
});