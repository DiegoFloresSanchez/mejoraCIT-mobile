import React, { useState, useEffect } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import { StatusBar } from 'expo-status-bar';
import { supabase } from "./src/supabaseClient";

import LoginScreen  from "./src/screens/loginScreen";
import SignupScreen from "./src/screens/signupScreen";
import HomeScreen   from "./src/screens/homeScreen";
import ReportScreen from "./src/screens/reportScreen";

const Stack = createStackNavigator();

const HEADER = {
  headerStyle: { backgroundColor: '#0E0E14', elevation: 0, shadowOpacity: 0, borderBottomWidth: 1, borderBottomColor: '#1E1E2A' },
  headerTintColor: '#EDEDF0',
  headerTitleStyle: { fontWeight: '700', fontSize: 16, letterSpacing: 0.2 },
  headerBackTitleVisible: false,
};

export default function App() {
  const [session, setSession] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  return (
    <>
      <StatusBar style="light" />
      <NavigationContainer>
        <Stack.Navigator initialRouteName={session ? "Home" : "Login"}>
          <Stack.Screen name="Login"  component={LoginScreen}  options={{ headerShown: false }} />
          <Stack.Screen name="SignUp" component={SignupScreen} options={{ ...HEADER, title: "Nueva cuenta" }} />
          <Stack.Screen name="Home"   component={HomeScreen}   options={{ ...HEADER, title: "MejoraCit" }} />
          <Stack.Screen name="Report" component={ReportScreen} options={{ ...HEADER, title: "Nuevo reporte" }} />
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
}
