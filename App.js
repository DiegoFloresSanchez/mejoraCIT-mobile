import React, { useState, useEffect } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import { supabase } from "./src/supabaseClient";

// Pantallas según tu estructura
import LoginScreen from "./src/screens/loginScreen";
import SignupScreen from "./src/screens/signupScreen";
import HomeScreen from "./src/screens/homeScreen";
import ReportScreen from "./src/screens/reportScreen";

const Stack = createStackNavigator();

export default function App() {
  const [session, setSession] = useState(null);

  useEffect(() => {
    // Revisar sesión actual al abrir la app
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    // Escuchar cambios en la sesión (Login/Logout)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName={session ? "Home" : "Login"}>
        <Stack.Screen
          name="Login"
          component={LoginScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="SignUp"
          component={SignupScreen}
          options={{ title: "Registro" }}
        />
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{ title: "Mapa MejoraCit" }}
        />
        <Stack.Screen
          name="Report"
          component={ReportScreen}
          options={{ title: "Nuevo Reporte" }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
