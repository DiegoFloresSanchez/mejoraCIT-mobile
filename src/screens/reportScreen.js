import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Alert, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CommonActions } from '@react-navigation/native'; // Para resetear la pila
import { supabase } from '../supabaseClient'; //

const CATEGORIES = [
  { id: '1', name: 'Bache', icon: 'alert-decagram', color: '#E74C3C', type: 'pothole' },
  { id: '2', name: 'Policía', icon: 'shield-check', color: '#2E86C1', type: 'crime' },
  { id: '3', name: 'Basura', icon: 'trash-can', color: '#95a5a6', type: 'garbage' },
  { id: '4', name: 'Accidente', icon: 'car-crash', color: '#F39C12', type: 'accident' },
  { id: '5', name: 'Luminaria', icon: 'lightbulb-on', color: '#F1C40F', type: 'lighting' },
];

export default function ReportScreen({ route, navigation }) {
  const [loading, setLoading] = useState(false);
  const { latitude, longitude } = route.params;

  const handleSendReport = async (category) => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      const newReport = {
        type: category.type,
        description: `Reporte de ${category.name} en Puebla`,
        severity: 'medium',
        status: 'pending',
        lat: latitude,
        lng: longitude,
        location: `POINT(${longitude} ${latitude})`, // Fix para restricción NOT NULL
        is_anonymous: !user,
        tracking_id: `MC-${Math.floor(1000 + Math.random() * 9000)}`,
        user_id: user ? user.id : null,
      };

      const { error } = await supabase.from('incidents').insert([newReport]);
      if (error) throw error;

      Alert.alert("¡Éxito!", "Reporte enviado. Gracias por mejorar Puebla.");

      // Limpiar historial de navegación para evitar "encimado"
      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: 'Home' }],
        })
      );
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#4A90E2" /></View>;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>¿Qué está pasando?</Text>
      <FlatList
        data={CATEGORIES}
        numColumns={2}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => handleSendReport(item)}>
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
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20, textAlign: 'center', marginTop: 20 },
  card: { flex: 1, alignItems: 'center', margin: 10, padding: 20, backgroundColor: '#f9f9f9', borderRadius: 15, elevation: 3 },
  iconCircle: { width: 70, height: 70, borderRadius: 35, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  cardText: { fontSize: 16, fontWeight: '600' }
});