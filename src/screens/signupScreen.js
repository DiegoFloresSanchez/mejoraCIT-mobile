import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
  ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import { supabase } from '../supabaseClient';

export default function SignUpScreen({ navigation }) {
  const [fullName, setFullName]         = useState('');
  const [email, setEmail]               = useState('');
  const [password, setPassword]         = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading]           = useState(false);

  const handleSignUp = async () => {
    if (!email || !password || !fullName) {
      Alert.alert("Error", "Todos los campos son obligatorios.");
      return;
    }
    if (password.length < 8) {
      Alert.alert("Error", "La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { full_name: fullName } }
      });
      if (error) {
        if (error.message.includes("already registered") || error.status === 422) {
          Alert.alert("Aviso", "Este correo ya está registrado. Intenta iniciar sesión.");
        } else {
          Alert.alert("Error de registro", error.message);
        }
      } else {
        Alert.alert(
          data?.session === null ? "¡Registro exitoso!" : "¡Bienvenido!",
          "Tu cuenta ha sido creada."
        );
        navigation.goBack();
      }
    } catch {
      Alert.alert("Error", "Ocurrió un error inesperado al conectar con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={s.wrapper} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

        <Text style={s.heading}>Crea tu cuenta</Text>
        <Text style={s.sub}>Registra reportes y sigue el estado de tus folios</Text>

        {[
          { label: 'Nombre completo',    icon: 'user',   key: 'name',  placeholder: 'Tu nombre',          value: fullName,  set: setFullName,  secure: false,  type: 'default'     },
          { label: 'Correo electrónico', icon: 'mail',   key: 'email', placeholder: 'tu@correo.com',      value: email,     set: setEmail,     secure: false,  type: 'email-address' },
          { label: 'Contraseña',         icon: 'lock',   key: 'pass',  placeholder: 'Mínimo 8 caracteres', value: password,  set: setPassword,  secure: true,   type: 'default'     },
        ].map((f) => (
          <View key={f.key} style={s.field}>
            <Text style={s.label}>{f.label}</Text>
            <View style={s.inputWrap}>
              <Feather name={f.icon} size={16} color="#52526E" style={s.inputIcon} />
              <TextInput
                style={s.input}
                placeholder={f.placeholder}
                placeholderTextColor="#3A3A50"
                value={f.value}
                onChangeText={f.set}
                secureTextEntry={f.secure && !showPassword}
                autoCapitalize="none"
                keyboardType={f.type}
              />
              {f.secure && (
                <TouchableOpacity onPress={() => setShowPassword(v => !v)} style={s.eyeBtn}>
                  <Feather name={showPassword ? "eye-off" : "eye"} size={16} color="#52526E" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}

        <TouchableOpacity style={s.primary} onPress={handleSignUp} disabled={loading}>
          {loading
            ? <ActivityIndicator color="#fff" size="small" />
            : <>
                <Text style={s.primaryText}>Crear cuenta</Text>
                <Feather name="user-plus" size={16} color="#fff" />
              </>
          }
        </TouchableOpacity>

        <TouchableOpacity style={s.back} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>¿Ya tienes cuenta? <Text style={s.accent}>Inicia sesión</Text></Text>
        </TouchableOpacity>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#09090F' },
  scroll:  { flexGrow: 1, paddingHorizontal: 24, paddingTop: 32, paddingBottom: 44, backgroundColor: '#09090F' },

  heading: { color: '#EDEDF0', fontSize: 30, fontWeight: '800', letterSpacing: -0.8, marginBottom: 8 },
  sub:     { color: '#52526E', fontSize: 14, lineHeight: 20, marginBottom: 36 },

  field:    { marginBottom: 14 },
  label:    { color: '#52526E', fontSize: 11, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 7 },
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
    backgroundColor: '#FF6900', height: 52, borderRadius: 12, marginTop: 28,
    shadowColor: '#FF6900', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 12,
    elevation: 12,
  },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  back:     { alignItems: 'center', marginTop: 24 },
  backText: { color: '#52526E', fontSize: 14 },
  accent:   { color: '#FF6900', fontWeight: '700' },
});
