import React, { useEffect, useState, useRef } from 'react';
import { 
  StyleSheet, View, Dimensions, ActivityIndicator, 
  Alert, TouchableOpacity, Platform, Text 
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location'; 
import { supabase } from '../supabaseClient'; // Basado en tu estructura

export default function HomeScreen() {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState(null);
  
  // VARIABLE CLAVE: Aquí guardaremos la ubicación del nuevo reporte (FR3)
  const [selectedLocation, setSelectedLocation] = useState(null);
  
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
      Alert.alert("Permiso Denegado", "El mapa necesita tu ubicación para funcionar.");
      return;
    }
    let location = await Location.getCurrentPositionAsync({});
    setUserLocation(location.coords);
  };

  const fetchIncidents = async () => {
    try {
      const { data, error } = await supabase.from('incidents').select('*');
      if (error) throw error;
      setIncidents(data || []);
    } catch (error) {
      console.error("Error cargando incidentes:", error.message);
    } finally {
      setLoading(false);
    }
  };

  // Función para capturar coordenadas al dejar presionado (FR3)
  const handleLongPress = (event) => {
    const coords = event.nativeEvent.coordinate;
    setSelectedLocation(coords); // Guardamos latitud y longitud en la variable
    console.log("Coordenadas seleccionadas:", coords);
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

  if (loading && !userLocation) {
    return (
      <View style={styles.center}><ActivityIndicator size="large" color="#4A90E2" /></View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={{
          latitude: userLocation?.latitude || 19.0413,
          longitude: userLocation?.longitude || -98.2062,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
        onLongPress={handleLongPress} // EVENTO PARA DETECTAR EL CLIC LARGO
        showsUserLocation={true}
      >
        {/* Renderizar reportes existentes de Supabase */}
        {incidents.map((incident) => (
          <Marker
            key={incident.id}
            coordinate={{
              latitude: incident.latitude || 19.0413,
              longitude: incident.longitude || -98.2062,
            }}
            title={incident.type}
            pinColor={incident.severity === 'high' ? 'red' : 'orange'}
          />
        ))}

        {/* MARCADOR TEMPORAL: Aparece solo cuando el usuario selecciona un punto */}
        {selectedLocation && (
          <Marker
            coordinate={selectedLocation}
            title="Nuevo Reporte"
            description="Presiona el botón '+' para confirmar"
            pinColor="green" // Diferente color para distinguirlo
          />
        )}
      </MapView>

      {/* Instrucción visual para el ciudadano */}
      {!selectedLocation && (
        <View style={styles.instructionBox}>
          <Text style={styles.instructionText}>Mantén presionado para marcar un incidente</Text>
        </View>
      )}

      {/* Botón de centrado */}
      <TouchableOpacity style={styles.locationButton} onPress={goToMyLocation}>
        <Ionicons name="locate" size={30} color="#4A90E2" />
      </TouchableOpacity>

      {/* BOTÓN DE CREAR (Aparece solo si hay una ubicación seleccionada) */}
      {selectedLocation && (
        <TouchableOpacity 
          style={styles.fab} 
          onPress={() => Alert.alert("Coordenadas capturadas", `Lat: ${selectedLocation.latitude}\nLon: ${selectedLocation.longitude}`)}
        >
          <Ionicons name="add" size={35} color="white" />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { width: '100%', height: '100%' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  locationButton: {
    position: 'absolute', bottom: 30, right: 20,
    backgroundColor: 'white', padding: 12, borderRadius: 50, elevation: 5
  },
  fab: { // Floating Action Button
    position: 'absolute', bottom: 100, right: 20,
    backgroundColor: '#4A90E2', padding: 15, borderRadius: 50, elevation: 8
  },
  instructionBox: {
    position: 'absolute', top: 50, alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)', padding: 10, borderRadius: 20
  },
  instructionText: { color: 'white', fontWeight: 'bold' }
});