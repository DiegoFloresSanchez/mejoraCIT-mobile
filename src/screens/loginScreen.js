import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { supabase } from '../supabaseClient';

export default function LoginScreen({ navigation }) {
  const [email, setEmail]               = useState('');
  const [password, setPassword]         = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading]           = useState(false);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert("Aviso", "Ingresa correo y contraseña.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) Alert.alert("Error", "Credenciales inválidas, intenta de nuevo.");
    else navigation.navigate('Home');
    setLoading(false);
  };

  return (
    <KeyboardAvoidingView style={s.wrapper} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        {/* ── Brand ── */}
        <View style={s.brand}>
          <View style={s.logoRing}>
            <View style={s.logoInner}>
              <Feather name="map-pin" size={28} color="#fff" />
            </View>
          </View>
          <Text style={s.appName}>MejoraCit</Text>
          <View style={s.badge}><Text style={s.badgeText}>PUEBLA · BETA</Text></View>
          <Text style={s.tagline}>Reporta incidentes y mejora tu ciudad</Text>
        </View>

        {/* ── Form ── */}
        <View style={s.form}>
          <Text style={s.formTitle}>Iniciar sesión</Text>

          <View style={s.field}>
            <Text style={s.label}>Correo electrónico</Text>
            <View style={s.inputWrap}>
              <Feather name="mail" size={16} color="#52526E" style={s.inputIcon} />
              <TextInput
                style={s.input}
                placeholder="tu@correo.com"
                placeholderTextColor="#3A3A50"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>
          </View>

          <View style={s.field}>
            <Text style={s.label}>Contraseña</Text>
            <View style={s.inputWrap}>
              <Feather name="lock" size={16} color="#52526E" style={s.inputIcon} />
              <TextInput
                style={s.input}
                placeholder="Tu contraseña"
                placeholderTextColor="#3A3A50"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(v => !v)} style={s.eyeBtn}>
                <Feather name={showPassword ? "eye-off" : "eye"} size={16} color="#52526E" />
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity style={s.primary} onPress={handleLogin} disabled={loading}>
            {loading
              ? <ActivityIndicator color="#fff" size="small" />
              : <>
                  <Text style={s.primaryText}>Entrar</Text>
                  <Feather name="arrow-right" size={16} color="#fff" />
                </>
            }
          </TouchableOpacity>

          <TouchableOpacity style={s.secondaryLink} onPress={() => navigation.navigate('SignUp')}>
            <Text style={s.secondaryText}>¿Sin cuenta? <Text style={s.accentText}>Regístrate</Text></Text>
          </TouchableOpacity>
        </View>

        {/* ── Guest ── */}
        <View style={s.guestWrap}>
          <View style={s.ruleLine}><View style={s.rule} /><Text style={s.ruleText}>acceso rápido</Text><View style={s.rule} /></View>
          <TouchableOpacity style={s.ghost} onPress={() => navigation.navigate('Home')}>
            <Feather name="user" size={15} color="#8888A0" />
            <Text style={s.ghostText}>Continuar como invitado</Text>
          </TouchableOpacity>
          <Text style={s.guestSub}>Sin cuenta · Reporta de forma anónima</Text>
        </View>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#09090F' },
  scroll:  { flexGrow: 1, paddingHorizontal: 24, paddingTop: 70, paddingBottom: 44, backgroundColor: '#09090F' },

  /* brand */
  brand:    { alignItems: 'center', marginBottom: 56 },
  logoRing: {
    width: 90, height: 90, borderRadius: 28,
    backgroundColor: '#FF6900', justifyContent: 'center', alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#FF6900', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.5, shadowRadius: 24,
    elevation: 16,
  },
  logoInner: { width: 56, height: 56, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center' },
  appName:  { color: '#EDEDF0', fontSize: 36, fontWeight: '800', letterSpacing: -1, marginBottom: 8 },
  badge:    { backgroundColor: '#1C1C28', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 10, borderWidth: 1, borderColor: '#2C2C3C' },
  badgeText: { color: '#52526E', fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  tagline:  { color: '#6666820', fontSize: 14, color: '#666682' },

  /* form */
  form:      { marginBottom: 36 },
  formTitle: { color: '#EDEDF0', fontSize: 20, fontWeight: '700', marginBottom: 24 },
  field:     { marginBottom: 14 },
  label:     { color: '#6666820', color: '#52526E', fontSize: 11, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 7 },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#111118', borderWidth: 1, borderColor: '#222230',
    borderRadius: 12, paddingHorizontal: 14, height: 52,
  },
  inputIcon: { marginRight: 10 },
  input:     { flex: 1, color: '#EDEDF0', fontSize: 15 },
  eyeBtn:    { padding: 6 },
  primary: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#FF6900', height: 52, borderRadius: 12, marginTop: 24,
    shadowColor: '#FF6900', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 12,
    elevation: 12,
  },
  primaryText:    { color: '#fff', fontSize: 16, fontWeight: '700' },
  secondaryLink:  { alignItems: 'center', marginTop: 18 },
  secondaryText:  { color: '#6666820', color: '#52526E', fontSize: 14 },
  accentText:     { color: '#FF6900', fontWeight: '700' },

  /* guest */
  guestWrap:  { alignItems: 'center' },
  ruleLine:   { flexDirection: 'row', alignItems: 'center', width: '100%', marginBottom: 18 },
  rule:       { flex: 1, height: 1, backgroundColor: '#1A1A26' },
  ruleText:   { color: '#2E2E40', fontSize: 11, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase', marginHorizontal: 12 },
  ghost: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: '#1E1E2C', borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 24, marginBottom: 10,
  },
  ghostText:  { color: '#6666820', color: '#666682', fontSize: 14, fontWeight: '600' },
  guestSub:   { color: '#3A3A50', fontSize: 12 },
});
