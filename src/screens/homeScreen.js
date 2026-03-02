import React, { useEffect, useState, useRef } from 'react';
import { StyleSheet, View, Dimensions, ActivityIndicator, Alert, TouchableOpacity, Platform, Text } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons'; 
import * as Location from 'expo-location'; 
import { supabase } from '../supabaseClient'; //

export default function HomeScreen({ navigation }) {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState(null);
  
  // 1. Estado para el incidente que el usuario toca en el mapa
  const [selectedIncident, setSelectedIncident] = useState(null);
  
  const mapRef = useRef(null);

  useEffect(() => {
    (async () => {
      await requestLocationPermission();
      await fetchIncidents();
    })();
  }, []);

  const requestLocationPermission = async () => {
    let { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert("Error", "Se requieren permisos de GPS.");
      return;
    }
    let location = await Location.getCurrentPositionAsync({});
    setUserLocation(location.coords);
  };

  const fetchIncidents = async () => {
    try {
      setLoading(true);
      // Usamos la vista que ya sincronizamos con lat/lng
      const { data, error } = await supabase.from('public_incidents').select('*');
      if (error) throw error;
      setIncidents(data || []);
    } catch (error) {
      console.error("Error al cargar mapa:", error.message);
    } finally {
      setLoading(false);
    }
  };

  // 2. Función para registrar votos (Sigue ahí / Ya no está)
  const handleVote = async (id, currentCount, type) => {
    try {
      const column = type === 'up' ? 'upvotes' : 'downvotes';
      
      // Actualizamos la tabla principal 'incidents'
      const { error } = await supabase
        .from('incidents')
        .update({ [column]: (currentCount || 0) + 1 })
        .eq('id', id);

      if (error) throw error;

      Alert.alert("¡Voto registrado!", "Gracias por ayudar a mantener MejoraCit actualizado.");
      
      // Cerramos el panel y refrescamos los datos para ver los nuevos números
      setSelectedIncident(null);
      await fetchIncidents(); 
    } catch (error) {
      Alert.alert("Error", "No se pudo registrar tu voto.");
    }
  };

  const goToMyLocation = async () => {
    let location = await Location.getCurrentPositionAsync({});
    mapRef.current?.animateToRegion({
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    }, 1000);
  };

  return (
    <View style={styles.container}>
      {loading && !userLocation ? (
        <View style={styles.center}><ActivityIndicator size="large" color="#4A90E2" /></View>
      ) : (
        <MapView
          ref={mapRef}
          style={styles.map}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          initialRegion={{
            latitude: userLocation?.latitude || 19.0413,
            longitude: userLocation?.longitude || -98.2062,
            latitudeDelta: 0.05, longitudeDelta: 0.05,
          }}
          showsUserLocation={true}
          // Si tocas el mapa en un lugar vacío, se cierra el detalle
          onPress={() => setSelectedIncident(null)}
        >
          {incidents.map((incident) => (
            <Marker
              key={incident.id}
              coordinate={{
                latitude: incident.lat, //
                longitude: incident.lng, //
              }}
              pinColor={incident.severity === 'high' ? 'red' : 'orange'}
              // Al tocar el marcador, guardamos los datos del incidente
              onPress={(e) => {
                e.stopPropagation(); // Evita que el MapView reciba el clic y cierre el detalle
                setSelectedIncident(incident);
              }}
            />
          ))}
        </MapView>
      )}

      {/* 3. Panel de Detalle (Se muestra solo si hay algo seleccionado) */}
      {selectedIncident && (
        <View style={styles.detailContainer}>
          <Text style={styles.detailTitle}>{selectedIncident.type.toUpperCase()}</Text>
          <Text style={styles.detailDescription}>{selectedIncident.description || "Sin descripción disponible"}</Text>
          <Text style={styles.detailFolio}>Folio: {selectedIncident.tracking_id}</Text>

          <View style={styles.voteRow}>
            <TouchableOpacity 
              style={[styles.voteButton, { backgroundColor: '#27ae60' }]} 
              onPress={() => handleVote(selectedIncident.id, selectedIncident.upvotes, 'up')}
            >
              <Ionicons name="thumbs-up" size={18} color="white" />
              <Text style={styles.voteText}>Sigue ahí ({selectedIncident.upvotes || 0})</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.voteButton, { backgroundColor: '#e74c3c' }]} 
              onPress={() => handleVote(selectedIncident.id, selectedIncident.downvotes, 'down')}
            >
              <Ionicons name="trash" size={18} color="white" />
              <Text style={styles.voteText}>Ya no está ({selectedIncident.downvotes || 0})</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <TouchableOpacity 
        style={[styles.fab, selectedIncident ? { bottom: 220 } : {}]} // Se sube si el panel está abierto
        onPress={() => navigation.navigate('Report', { 
          latitude: userLocation.latitude, 
          longitude: userLocation.longitude 
        })}
      >
        <Ionicons name="add" size={40} color="white" />
      </TouchableOpacity>

      <TouchableOpacity 
        style={[styles.locationButton, selectedIncident ? { bottom: 310 } : {}]} // Se sube si el panel está abierto
        onPress={goToMyLocation}
      >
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
  
  // Estilos para el detalle tipo Waze
  detailContainer: {
    position: 'absolute',
    bottom: 30,
    left: 15,
    right: 15,
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  detailTitle: { fontSize: 18, fontWeight: 'bold', color: '#2c3e50', marginBottom: 5 },
  detailDescription: { fontSize: 14, color: '#7f8c8d', marginBottom: 10 },
  detailFolio: { fontSize: 12, color: '#bdc3c7', marginBottom: 15 },
  voteRow: { flexDirection: 'row', justifyContent: 'space-between' },
  voteButton: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    padding: 10, 
    borderRadius: 12, 
    width: '48%' 
  },
  voteText: { color: 'white', fontWeight: 'bold', marginLeft: 8, fontSize: 13 }
});