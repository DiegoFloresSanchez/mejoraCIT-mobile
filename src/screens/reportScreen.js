import React, { useState } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, 
  FlatList, Alert, ActivityIndicator 
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '../supabaseClient'; // Basado en tu estructura

const CATEGORIES = [
  { id: '1', name: 'Bache', icon: 'alert-decagram', color: '#E74C3C', type: 'pothole' },
  { id: '2', name: 'Policía', icon: 'shield-check', color: '#2E86C1', type: 'crime' },
  { id: '3', name: 'Inundación', icon: 'water', color: '#3498DB', type: 'flood' },
  { id: '4', name: 'Accidente', icon: 'car-crash', color: '#F39C12', type: 'accident' },
  { id: '5', name: 'Luminaria', icon: 'lightbulb-on', color: '#F1C40F', type: 'lighting' },
];

export default function ReportScreen({ route, navigation }) {
  const [loading, setLoading] = useState(false);
  
  // Extraemos las coordenadas enviadas desde HomeScreen
  const { latitude, longitude } = route.params;

  const handleSendReport = async (category) => {
    setLoading(true);
    try {
      // 1. Verificar sesión del usuario
      const { data: { user } } = await supabase.auth.getUser();

      // 2. Construir el objeto del reporte sincronizado con tu tabla 'incidents'
      const newReport = {
        type: category.type, //
        description: `Reporte de ${category.name} detectado por ciudadano`,
        severity: 'medium', // Valor por defecto del enum
        status: 'pending', // Valor inicial del reporte
        lat: latitude, //
        lng: longitude, //
        
        // 📍 SOLUCIÓN AL ERROR: Enviamos la columna 'location' requerida
        // Formato WKT: POINT(longitud latitud)
        location: `POINT(${longitude} ${latitude})`, 
        
        is_anonymous: !user, // true si no hay sesión iniciada
        tracking_id: `MC-${Math.floor(1000 + Math.random() * 9000)}`, // Folio de seguimiento
        user_id: user ? user.id : null, // ID de auth.users si está logueado
      };

      // 3. Insertar en la tabla principal 'incidents'
      const { error } = await supabase
        .from('incidents')
        .insert([newReport]);

      if (error) throw error;

      Alert.alert(
        "¡Éxito!", 
        `Reporte de ${category.name} enviado. \nFolio: ${newReport.tracking_id}`
      );
      navigation.navigate('Home'); // Regresar al mapa para ver el marcador
    } catch (error) {
      // Captura el error de restricción NOT NULL si falta algo
      Alert.alert("Error al guardar", error.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#4A90E2" />
        <Text style={styles.loadingText}>Subiendo reporte a MejoraCit...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>¿Qué está pasando?</Text>
      <FlatList
        data={CATEGORIES}
        numColumns={2}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity 
            style={styles.card} 
            onPress={() => handleSendReport(item)}
            activeOpacity={0.7}
          >
            <View style={[styles.iconCircle, { backgroundColor: item.color }]}>
              <MaterialCommunityIcons name={item.icon} size={40} color="white" />
            </View>
            <Text style={styles.cardText}>{item.name}</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 15, fontSize: 16, color: '#666' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20, textAlign: 'center', marginTop: 20, color: '#333' },
  card: { 
    flex: 1, 
    alignItems: 'center', 
    margin: 10, 
    padding: 20, 
    backgroundColor: '#f9f9f9', 
    borderRadius: 15,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 }
  },
  iconCircle: { width: 70, height: 70, borderRadius: 35, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  cardText: { fontSize: 16, fontWeight: '600', color: '#444' }
}); 