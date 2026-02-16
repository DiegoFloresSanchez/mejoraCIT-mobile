import React, { useState, useEffect } from 'react';
import { View, Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';

// Configuración de Supabase
import { supabase } from './src/supabaseClient';

// Pantallas
import LoginScreen from './src/screens/loginScreen'; 
import SignUpScreen from './src/screens/signupScreen';

// Marcador de posición para el Mapa (FR13)
const HomeScreen = () => (
  <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
    <Text>Mapa Público (FR13) - Próximamente</Text>
  </View>
);

const Stack = createStackNavigator();

export default function App() {
  const [session, setSession] = useState(null);

  useEffect(() => {
    // 1. Verificar sesión activa al arrancar la app
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    // 2. Escuchar cambios de estado (Login, Logout, Registro)
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    // Limpieza del listener al desmontar el componente
    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Login">
        
        <Stack.Screen 
          name="Login" 
          component={LoginScreen} 
          options={{ headerShown: false }} 
        />

        <Stack.Screen 
          name="SignUp" 
          component={SignUpScreen} 
          options={{ title: 'Registro de Ciudadano' }} 
        />

        <Stack.Screen 
          name="Home" 
          component={HomeScreen} 
          options={{ title: 'MejoraCit - Mapa' }} 
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}