import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Alert, ActivityIndicator, Image
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { CommonActions } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../supabaseClient';

const CATEGORIES = [
  { id: '1', name: 'Bache',     icon: 'alert-triangle', color: '#EF4444', type: 'pothole',  desc: 'Daño en vialidad o acera'        },
  { id: '2', name: 'Policía',   icon: 'shield',         color: '#3B82F6', type: 'crime',    desc: 'Situación de seguridad pública'   },
  { id: '3', name: 'Basura',    icon: 'trash-2',        color: '#6B7280', type: 'garbage',  desc: 'Residuos en vía pública'          },
  { id: '4', name: 'Accidente', icon: 'alert-octagon',  color: '#F59E0B', type: 'accident', desc: 'Accidente de tráfico'             },
  { id: '5', name: 'Luminaria', icon: 'zap',            color: '#EAB308', type: 'lighting', desc: 'Falla de alumbrado público'       },
];

export default function ReportScreen({ route, navigation }) {
  const { latitude, longitude } = route.params;
  const [loading, setLoading]                     = useState(false);
  const [selectedCategory, setSelectedCategory]   = useState(null); // null = paso 1, objeto = paso 2
  const [photo, setPhoto]                         = useState(null); // asset de ImagePicker o null

  /* ── Picker ── */
  const pickPhoto = async (source) => {
    if (source === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') { Alert.alert("Permiso denegado", "Necesitas permitir acceso a la cámara."); return; }
      const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: false, base64: true });
      if (!r.canceled) setPhoto(r.assets[0]);
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') { Alert.alert("Permiso denegado", "Necesitas permitir acceso a la galería."); return; }
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: false, base64: true });
      if (!r.canceled) setPhoto(r.assets[0]);
    }
  };

  const handlePickPhoto = () => {
    Alert.alert("Agregar foto", "¿De dónde quieres tomar la foto?", [
      { text: "Cámara",   onPress: () => pickPhoto('camera')  },
      { text: "Galería",  onPress: () => pickPhoto('gallery') },
      { text: "Cancelar", style: "cancel" },
    ]);
  };

  /* ── Submit ── */
  const handleSendReport = async () => {
    setLoading(true);
    try {
      let mediaUrls = null;

      if (photo) {
        // Convertir base64 a Uint8Array (confiable en Hermes/React Native)
        const byteCharacters = atob(photo.base64);
        const byteArray = new Uint8Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) byteArray[i] = byteCharacters.charCodeAt(i);

        const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
        const { error: uploadError } = await supabase.storage
          .from('incident-photos').upload(fileName, byteArray, { contentType: 'image/jpeg', upsert: false });
        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage.from('incident-photos').getPublicUrl(fileName);
        mediaUrls = [publicUrl];
      }

      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from('incidents').insert([{
        type:         selectedCategory.type,
        description:  `Reporte de ${selectedCategory.name} en Puebla`,
        severity:     'medium',
        status:       'pending',
        lat:          latitude,
        lng:          longitude,
        location:     `POINT(${longitude} ${latitude})`,
        is_anonymous: !user,
        tracking_id:  `MC-${Math.floor(1000 + Math.random() * 9000)}`,
        user_id:      user ? user.id : null,
        media_urls:   mediaUrls,
      }]);
      if (error) throw error;

      Alert.alert("¡Éxito!", "Reporte enviado. Gracias por mejorar Puebla.");
      navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] }));
    } catch (err) {
      Alert.alert("Error", err.message);
    } finally {
      setLoading(false);
    }
  };

  /* ── Loading ── */
  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#FF6900" />
        <Text style={s.loadingText}>Enviando reporte...</Text>
      </View>
    );
  }

  /* ── PASO 2: Confirmación ── */
  if (selectedCategory) {
    return (
      <ScrollView style={s.root} contentContainerStyle={s.step2} showsVerticalScrollIndicator={false}>

        {/* Selected category card */}
        <View style={[s.confirmCard, { borderColor: selectedCategory.color + '40' }]}>
          <View style={[s.confirmIcon, { backgroundColor: selectedCategory.color + '18' }]}>
            <Feather name={selectedCategory.icon} size={36} color={selectedCategory.color} />
          </View>
          <View style={s.confirmText}>
            <Text style={s.confirmName}>{selectedCategory.name}</Text>
            <Text style={s.confirmDesc}>{CATEGORIES.find(c => c.id === selectedCategory.id)?.desc}</Text>
          </View>
          <View style={[s.colorBar, { backgroundColor: selectedCategory.color }]} />
        </View>

        {/* Location row */}
        <View style={s.locRow}>
          <Feather name="map-pin" size={13} color="#52526E" />
          <Text style={s.locText}>Coordenadas registradas · Puebla</Text>
        </View>

        {/* Photo area */}
        <Text style={s.sectionLabel}>FOTOGRAFÍA</Text>
        {photo ? (
          <Image source={{ uri: photo.uri }} style={s.photoPreview} resizeMode="cover" />
        ) : (
          <TouchableOpacity style={s.photoSlot} onPress={handlePickPhoto}>
            <View style={s.photoSlotInner}>
              <Feather name="camera" size={28} color="#3A3A50" />
              <Text style={s.photoSlotTitle}>Agregar foto</Text>
              <Text style={s.photoSlotSub}>Opcional · Cámara o galería</Text>
            </View>
          </TouchableOpacity>
        )}

        {photo && (
          <TouchableOpacity style={s.changePhoto} onPress={handlePickPhoto}>
            <Feather name="refresh-cw" size={14} color="#52526E" />
            <Text style={s.changePhotoText}>Cambiar foto</Text>
          </TouchableOpacity>
        )}

        {/* Actions */}
        <TouchableOpacity style={s.sendBtn} onPress={handleSendReport}>
          <Feather name="send" size={16} color="#fff" />
          <Text style={s.sendText}>Enviar reporte</Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.backBtn} onPress={() => { setSelectedCategory(null); setPhoto(null); }}>
          <Feather name="chevron-left" size={14} color="#52526E" />
          <Text style={s.backText}>Cambiar categoría</Text>
        </TouchableOpacity>

      </ScrollView>
    );
  }

  /* ── PASO 1: Categorías ── */
  return (
    <ScrollView style={s.root} contentContainerStyle={s.step1} showsVerticalScrollIndicator={false}>

      <Text style={s.stepTitle}>¿Qué está pasando?</Text>
      <Text style={s.stepSub}>Selecciona el tipo de incidente a reportar</Text>

      {CATEGORIES.map((item) => (
        <TouchableOpacity key={item.id} style={s.catItem} onPress={() => setSelectedCategory(item)}>
          <View style={[s.catIconBox, { backgroundColor: item.color + '18' }]}>
            <Feather name={item.icon} size={20} color={item.color} />
          </View>
          <View style={s.catBody}>
            <Text style={s.catName}>{item.name}</Text>
            <Text style={s.catDesc}>{item.desc}</Text>
          </View>
          <Feather name="chevron-right" size={16} color="#2E2E40" />
        </TouchableOpacity>
      ))}

    </ScrollView>
  );
}

const s = StyleSheet.create({
  root:        { flex: 1, backgroundColor: '#09090F' },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#09090F' },
  loadingText: { color: '#52526E', marginTop: 14, fontSize: 14 },

  /* ── Step 1 ── */
  step1:     { paddingHorizontal: 16, paddingTop: 28, paddingBottom: 40 },
  stepTitle: { color: '#EDEDF0', fontSize: 26, fontWeight: '800', letterSpacing: -0.6, marginBottom: 6 },
  stepSub:   { color: '#52526E', fontSize: 14, marginBottom: 28 },

  catItem: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#0E0E16', borderRadius: 16, padding: 16, marginBottom: 10,
    borderWidth: 1, borderColor: '#1A1A26',
  },
  catIconBox: { width: 48, height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  catBody:    { flex: 1 },
  catName:    { color: '#EDEDF0', fontSize: 15, fontWeight: '700', marginBottom: 3 },
  catDesc:    { color: '#52526E', fontSize: 12 },

  /* ── Step 2 ── */
  step2:   { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 44 },

  confirmCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#0E0E16', borderRadius: 18, padding: 16, marginBottom: 14,
    borderWidth: 1, overflow: 'hidden', position: 'relative',
  },
  confirmIcon: { width: 60, height: 60, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  confirmText: { flex: 1 },
  confirmName: { color: '#EDEDF0', fontSize: 18, fontWeight: '800', marginBottom: 3 },
  confirmDesc: { color: '#52526E', fontSize: 13 },
  colorBar:    { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, borderTopLeftRadius: 18, borderBottomLeftRadius: 18 },

  locRow:    { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 22 },
  locText:   { color: '#3A3A50', fontSize: 12 },

  sectionLabel: { color: '#3A3A50', fontSize: 10, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 10 },

  photoPreview: { width: '100%', height: 210, borderRadius: 16, marginBottom: 10 },
  photoSlot:    {
    width: '100%', borderRadius: 16, marginBottom: 10,
    borderWidth: 1.5, borderColor: '#1E1E2C', borderStyle: 'dashed',
    backgroundColor: '#0E0E16',
  },
  photoSlotInner: { alignItems: 'center', paddingVertical: 40 },
  photoSlotTitle: { color: '#3A3A50', fontSize: 15, fontWeight: '700', marginTop: 10, marginBottom: 4 },
  photoSlotSub:   { color: '#2A2A38', fontSize: 12 },

  changePhoto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 10, paddingVertical: 6 },
  changePhotoText: { color: '#52526E', fontSize: 13, fontWeight: '600' },

  sendBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#FF6900', padding: 16, borderRadius: 14, marginTop: 8, marginBottom: 10,
    shadowColor: '#FF6900', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 12,
    elevation: 12,
  },
  sendText:  { color: '#fff', fontWeight: '700', fontSize: 16 },

  backBtn:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 12 },
  backText:  { color: '#3A3A50', fontSize: 14, fontWeight: '500' },
});
