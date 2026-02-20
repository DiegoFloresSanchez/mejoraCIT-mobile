import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../supabaseClient';

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Función de Autenticación
  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert("Aviso", "Por favor ingresa correo y contraseña.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    
    if (error) Alert.alert("Error", "Credenciales inválidas. Correo o contraseña incorrectos.");
    else navigation.navigate('Home'); // Al entrar, se activa el listener de App.js
    
    setLoading(false);
  };

  // 2. Conexión para Invitado (Requerimiento FR1)
  const handleGuestAccess = () => {
    // Pasa directo al mapa sin validar sesión
    navigation.navigate('Home'); 
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <View style={styles.logoBox}><Text style={styles.logoText}>MC</Text></View>
        <Text style={styles.title}>MejoraCit</Text>
        <Text style={styles.subtitle}>Reporta incidentes y mejora tu ciudad</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Correo Electrónico</Text>
        <TextInput 
          style={styles.input} 
          placeholder="ejemplo@correo.com" 
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />

        <Text style={styles.label}>Contraseña</Text>
        <View style={styles.passwordContainer}>
          <TextInput 
            style={styles.passwordInput} 
            placeholder="Tu contraseña" 
            secureTextEntry={!showPassword}
            value={password}
            onChangeText={setPassword}
          />
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
            <Ionicons name={showPassword ? "eye-off" : "eye"} size={20} color="gray" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.signInButton} onPress={handleLogin} disabled={loading}>
          {loading ? <ActivityIndicator color="white" /> : <Text style={styles.signInText}>Iniciar Sesión</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.registerLink} onPress={() => navigation.navigate('SignUp')}>
          <Text style={styles.registerText}>¿No tienes cuenta? Regístrate aquí</Text>
        </TouchableOpacity>
      </View>

      {/* REQUERIMIENTO FR1: Usuarios podrán reportar sin registro/login  */}
      <TouchableOpacity style={styles.guestButton} onPress={() => navigation.navigate('Home')}>
        <Text style={styles.guestTextHighlight}>Continuar como invitado</Text>
        <Text style={styles.guestSubtext}>Reporta de forma anónima sin crear cuenta</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, backgroundColor: '#f9f9f9', alignItems: 'center', flexGrow: 1 },
  header: { alignItems: 'center', marginVertical: 40 },
  logoBox: { backgroundColor: '#4A90E2', padding: 15, borderRadius: 12, marginBottom: 10 },
  logoText: { color: 'white', fontWeight: 'bold', fontSize: 24 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#333' },
  subtitle: { color: 'gray', marginTop: 5 },
  card: { backgroundColor: 'white', width: '100%', padding: 25, borderRadius: 20, elevation: 4 },
  label: { fontWeight: '600', marginBottom: 8, marginTop: 15 },
  input: { borderWidth: 1, borderColor: '#eee', padding: 12, borderRadius: 10, backgroundColor: '#fafafa' },
  passwordContainer: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#eee', borderRadius: 10, backgroundColor: '#fafafa', paddingRight: 10 },
  passwordInput: { flex: 1, padding: 12 },
  signInButton: { backgroundColor: '#4A90E2', padding: 16, borderRadius: 10, marginTop: 25, alignItems: 'center' },
  signInText: { color: 'white', fontWeight: 'bold' },
  registerLink: { marginTop: 20, alignItems: 'center' },
  registerText: { color: '#4A90E2' },
  guestButton: { marginTop: 50, alignItems: 'center' },
  guestTextHighlight: { color: '#333', fontWeight: 'bold', textDecorationLine: 'underline' },
  guestSubtext: { color: 'gray', fontSize: 12, marginTop: 5 }
});