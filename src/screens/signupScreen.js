import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { supabase } from '../supabaseClient';

export default function SignUpScreen({ navigation }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSignUp = async () => {
    // 1. Validaciones locales (Front-end)
    if (!email || !password || !fullName) {
      Alert.alert("Error", "Todos los campos son obligatorios.");
      return;
    }
    if (password.length < 8) {
      Alert.alert("Error", "La contraseña debe tener al menos 8 caracteres.");
      return;
    }
<<<<<<< HEAD
=======

>>>>>>> validacion-usuario-contrasena
    setLoading(true);
    
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } }
      });

      if (error) {
        // 2. Captura específica de "Usuario ya registrado"
        // Supabase suele devolver 'User already registered' o códigos específicos
        if (error.message.includes("already registered") || error.status === 422) {
          Alert.alert("Aviso", "Este correo electrónico ya está registrado. Intenta iniciar sesión.");
        } else {
          Alert.alert("Error de registro", error.message);
        }
      } else {
        // 3. Manejo de éxito
        // Nota: Si data.user existe pero data.session es null, es que necesita confirmar correo
        if (data?.user && data?.session === null) {
          Alert.alert(
            "¡Registro exitoso!", 
            "Revisa tu bandeja de entrada para confirmar tu cuenta antes de iniciar sesión."
          );
        } else {
          Alert.alert("¡Bienvenido!", "Tu cuenta ha sido creada exitosamente.");
        }
        navigation.goBack();
      }
    } catch (err) {
      Alert.alert("Error", "Ocurrió un error inesperado al conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <View style={styles.logoBox}><Ionicons name="person-add" size={30} color="white" /></View>
        <Text style={styles.title}>Nueva Cuenta</Text>
        <Text style={styles.subtitle}>Regístrate para dar seguimiento a tus folios</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Nombre Completo</Text>
        <TextInput style={styles.input} placeholder="Tu nombre" value={fullName} onChangeText={setFullName} />

        <Text style={styles.label}>Correo Electrónico</Text>
        <TextInput style={styles.input} placeholder="ejemplo@correo.com" value={email} onChangeText={setEmail} autoCapitalize="none" />

        <Text style={styles.label}>Contraseña</Text>
        <View style={styles.passwordContainer}>
          <TextInput 
            style={styles.passwordInput} 
            placeholder="Mínimo 8 caracteres" 
            secureTextEntry={!showPassword} 
            value={password}
            onChangeText={setPassword}
          />
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
            <Ionicons name={showPassword ? "eye-off" : "eye"} size={22} color="#888" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.signUpButton} onPress={handleSignUp} disabled={loading}>
          {loading ? <ActivityIndicator color="white" /> : <Text style={styles.signUpText}>Crear Cuenta</Text>}
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
        <Text style={styles.backText}>¿Ya tienes cuenta? Inicia sesión</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, backgroundColor: '#f9f9f9', alignItems: 'center', flexGrow: 1 },
  header: { alignItems: 'center', marginVertical: 30 },
  logoBox: { backgroundColor: '#4A90E2', padding: 15, borderRadius: 12, marginBottom: 10 },
  title: { fontSize: 28, fontWeight: 'bold' },
  subtitle: { color: 'gray', marginTop: 5, textAlign: 'center' },
  card: { backgroundColor: 'white', width: '100%', padding: 25, borderRadius: 20, elevation: 4 },
  label: { fontWeight: '600', marginBottom: 8, marginTop: 15 },
  input: { borderWidth: 1, borderColor: '#eee', padding: 12, borderRadius: 10, backgroundColor: '#fafafa' },
  passwordContainer: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#eee', borderRadius: 10, backgroundColor: '#fafafa', paddingRight: 10 },
  passwordInput: { flex: 1, padding: 12 },
  signUpButton: { backgroundColor: '#4A90E2', padding: 16, borderRadius: 10, marginTop: 25, alignItems: 'center' },
  signUpText: { color: 'white', fontWeight: 'bold' },
  backButton: { marginTop: 30 },
  backText: { color: '#4A90E2', fontWeight: '600' }
});