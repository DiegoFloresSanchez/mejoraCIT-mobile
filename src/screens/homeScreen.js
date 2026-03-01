import React, { useEffect, useState, useRef } from 'react';
import { StyleSheet, View, Dimensions, ActivityIndicator, Alert, TouchableOpacity, Platform } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons'; 
import * as Location from 'expo-location'; 
import { supabase } from '../supabaseClient'; //

export default function HomeScreen({ navigation }) {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState(null);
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
      // Ajustado al nombre real de tu tabla
      const { data, error } = await supabase.from('public_incidents').select('*');
      if (error) throw error;
      setIncidents(data || []);
    } catch (error) {
      console.error("Error al cargar mapa:", error.message);
    } finally {
      setLoading(false);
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
        >
          {incidents.map((incident) => (
            <Marker
              key={incident.id}
              coordinate={{
                latitude: incident.lat, // Cambiado a 'lat'
                longitude: incident.lng, // Cambiado a 'lng'
              }}
              title={incident.type}
              description={`Folio: ${incident.tracking_id}`}
              pinColor={incident.severity === 'high' ? 'red' : 'orange'}
            />
          ))}
        </MapView>
      )}

      <TouchableOpacity 
        style={styles.fab} 
        onPress={() => navigation.navigate('Report', { 
          latitude: userLocation.latitude, 
          longitude: userLocation.longitude 
        })}
      >
        <Ionicons name="add" size={40} color="white" />
      </TouchableOpacity>

      <TouchableOpacity style={styles.locationButton} onPress={goToMyLocation}>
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
  locationButton: { position: 'absolute', bottom: 130, right: 25, backgroundColor: 'white', padding: 10, borderRadius: 50, elevation: 5 }
});