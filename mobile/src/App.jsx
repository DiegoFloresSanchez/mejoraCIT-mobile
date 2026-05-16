import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import LoginScreen     from './screens/LoginScreen';
import SignupScreen    from './screens/SignupScreen';
import HomeScreen      from './screens/HomeScreen';
import ReportScreen    from './screens/ReportScreen';
import MyReportsScreen from './screens/MyReportsScreen';
import StatsScreen     from './screens/StatsScreen';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/app">
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: '#0E0E16',
              color: '#EDEDF0',
              border: '1px solid #1E1E2C',
              borderRadius: '16px',
              fontSize: '14px',
            },
            success: { iconTheme: { primary: '#FF6900', secondary: '#0E0E16' } },
            error:   { iconTheme: { primary: '#EF4444', secondary: '#0E0E16' } },
          }}
        />
        <Routes>
          <Route path="/"          element={<HomeScreen />} />
          <Route path="/login"     element={<LoginScreen />} />
          <Route path="/signup"    element={<SignupScreen />} />
          <Route path="/report"      element={<ReportScreen />} />
          <Route path="/my-reports" element={<MyReportsScreen />} />
          <Route path="/stats"     element={<StatsScreen />} />
          <Route path="*"          element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
