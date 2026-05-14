import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import LoginScreen  from './screens/LoginScreen';
import SignupScreen from './screens/SignupScreen';
import HomeScreen   from './screens/HomeScreen';
import ReportScreen from './screens/ReportScreen';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/app">
        <Routes>
          <Route path="/"       element={<HomeScreen />} />
          <Route path="/login"  element={<LoginScreen />} />
          <Route path="/signup" element={<SignupScreen />} />
          <Route path="/report" element={<ReportScreen />} />
          <Route path="*"       element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
