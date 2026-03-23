import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  Alert, ActivityIndicator, Image
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CommonActions } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../supabaseClient';

const CATEGORIES = [
  { id: '1', name: 'Bache',     icon: 'alert-decagram', color: '#E74C3C', type: 'pothole'  },
  { id: '2', name: 'Policía',   icon: 'shield-check',   color: '#2E86C1', type: 'crime'    },
  { id: '3', name: 'Basura',    icon: 'trash-can',      color: '#95a5a6', type: 'garbage'  },
  { id: '4', name: 'Accidente', icon: 'car-crash',      color: '#F39C12', type: 'accident' },
  { id: '5', name: 'Luminaria', icon: 'lightbulb-on',   color: '#F1C40F', type: 'lighting' },
];

export default function ReportScreen({ route, navigation }) {
  const { latitude, longitude } = route.params;
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null); // null = paso 1, objeto = paso 2
  const [photo, setPhoto] = useState(null);                        // asset de ImagePicker o null

  // Abre cámara o galería según la fuente elegida
  const pickPhoto = async (source) => {
    if (source === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert("Permiso denegado", "Necesitas permitir acceso a la cámara.");
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        allowsEditing: false,
        base64: true,
      });
      if (!result.canceled) setPhoto(result.assets[0]);

    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert("Permiso denegado", "Necesitas permitir acceso a la galería.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        allowsEditing: false,
        base64: true,
      });
      if (!result.canceled) setPhoto(result.assets[0]);
    }
  };

  // Muestra Alert para elegir fuente de la foto
  const handlePickPhoto = () => {
    Alert.alert("Agregar foto", "¿De dónde quieres tomar la foto?", [
      { text: "Cámara",   onPress: () => pickPhoto('camera')  },
      { text: "Galería",  onPress: () => pickPhoto('gallery') },
      { text: "Cancelar", style: "cancel" },
    ]);
  };

  // Envía el reporte (con o sin foto)
  const handleSendReport = async () => {
    setLoading(true);
    try {
      let mediaUrls = null;

      if (photo) {
        // Convertir base64 a Uint8Array (confiable en Hermes/React Native)
        const byteCharacters = atob(photo.base64);
        const byteArray = new Uint8Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteArray[i] = byteCharacters.charCodeAt(i);
        }

        const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;

        const { error: uploadError } = await supabase.storage
          .from('incident-photos')
          .upload(fileName, byteArray, { contentType: 'image/jpeg', upsert: false });

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('incident-photos')
          .getPublicUrl(fileName);

        mediaUrls = [publicUrl];
      }

      const { data: { user } } = await supabase.auth.getUser();

      const newReport = {
        type:        selectedCategory.type,
        description: `Reporte de ${selectedCategory.name} en Puebla`,
        severity:    'medium',
        status:      'pending',
        lat:         latitude,
        lng:         longitude,
        location:    `POINT(${longitude} ${latitude})`,
        is_anonymous: !user,
        tracking_id: `MC-${Math.floor(1000 + Math.random() * 9000)}`,
        user_id:     user ? user.id : null,
        media_urls:  mediaUrls,
      };

      const { error } = await supabase.from('incidents').insert([newReport]);
      if (error) throw error;

      Alert.alert("¡Éxito!", "Reporte enviado. Gracias por mejorar Puebla.");
      navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] }));
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#4A90E2" /></View>;
  }

  // PASO 2: pantalla de confirmación + foto
  if (selectedCategory) {
    return (
      <View style={styles.container}>
        {/* Categoría seleccionada */}
        <View style={styles.confirmCard}>
          <View style={[styles.iconCircle, { backgroundColor: selectedCategory.color }]}>
            <MaterialCommunityIcons name={selectedCategory.icon} size={40} color="white" />
          </View>
          <Text style={styles.confirmTitle}>{selectedCategory.name}</Text>
        </View>

        {/* Preview de foto */}
        {photo && (
          <Image
            source={{ uri: photo.uri }}
            style={styles.photoPreview}
            resizeMode="cover"
          />
        )}

        {/* Botón agregar/cambiar foto */}
        <TouchableOpacity style={styles.photoButton} onPress={handlePickPhoto}>
          <MaterialCommunityIcons name="camera-plus" size={22} color="#4A90E2" />
          <Text style={styles.photoButtonText}>
            {photo ? "Cambiar foto" : "Agregar foto (opcional)"}
          </Text>
        </TouchableOpacity>

        {/* Enviar reporte */}
        <TouchableOpacity style={styles.sendButton} onPress={handleSendReport}>
          <Text style={styles.sendButtonText}>Enviar reporte</Text>
        </TouchableOpacity>

        {/* Volver al paso 1 */}
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => { setSelectedCategory(null); setPhoto(null); }}
        >
          <Text style={styles.backButtonText}>← Cambiar categoría</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // PASO 1: grid de categorías
  return (
    <View style={styles.container}>
      <Text style={styles.title}>¿Qué está pasando?</Text>
      <FlatList
        data={CATEGORIES}
        numColumns={2}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => setSelectedCategory(item)}>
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
  container:       { flex: 1, padding: 20, backgroundColor: '#fff' },
  center:          { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title:           { fontSize: 24, fontWeight: 'bold', marginBottom: 20, textAlign: 'center', marginTop: 20 },
  card:            { flex: 1, alignItems: 'center', margin: 10, padding: 20, backgroundColor: '#f9f9f9', borderRadius: 15, elevation: 3 },
  iconCircle:      { width: 70, height: 70, borderRadius: 35, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  cardText:        { fontSize: 16, fontWeight: '600' },
  // Paso 2
  confirmCard:     { alignItems: 'center', marginTop: 30, marginBottom: 20 },
  confirmTitle:    { fontSize: 22, fontWeight: 'bold', marginTop: 12, color: '#2c3e50' },
  photoPreview:    { width: '100%', height: 200, borderRadius: 12, marginBottom: 16 },
  photoButton:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 14, borderWidth: 1.5, borderColor: '#4A90E2', borderRadius: 10, marginBottom: 12 },
  photoButtonText: { color: '#4A90E2', fontWeight: '600', marginLeft: 8, fontSize: 15 },
  sendButton:      { backgroundColor: '#4A90E2', padding: 16, borderRadius: 10, alignItems: 'center', marginBottom: 12 },
  sendButtonText:  { color: 'white', fontWeight: 'bold', fontSize: 16 },
  backButton:      { alignItems: 'center', padding: 10 },
  backButtonText:  { color: '#7f8c8d', fontSize: 14 },
});
