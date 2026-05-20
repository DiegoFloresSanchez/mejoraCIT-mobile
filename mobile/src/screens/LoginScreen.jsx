import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginScreen() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  const handleLogin = async () => {
    if (!email || !password) { setError('Ingresa correo y contraseña.'); return; }
    setLoading(true); setError('');
    try { await login(email, password); navigate('/'); }
    catch (err) {
      if (err.code === 'ERR_NETWORK' || !err.response) {
        setError('Sin conexión. Verifica tu red e intenta de nuevo.');
      } else {
        setError('Credenciales inválidas, intenta de nuevo.');
      }
    }
    finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-[#09090F] flex flex-col justify-center px-6 overflow-y-auto"
      style={{ paddingTop: 'max(48px, env(safe-area-inset-top))', paddingBottom: 'max(48px, env(safe-area-inset-bottom))' }}>
      {/* Brand */}
      <div className="flex flex-col items-center mb-12">
        <div className="w-20 h-20 rounded-3xl bg-[#FF6900] flex items-center justify-center mb-5 shadow-[0_10px_40px_rgba(255,105,0,0.45)]">
          <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" />
          </svg>
        </div>
        <h1 className="text-4xl font-extrabold text-[#EDEDF0] tracking-tight">MejoraCIT</h1>
        <span className="mt-2 text-[10px] font-bold tracking-widest text-[#52526E] bg-[#1C1C28] border border-[#2C2C3C] px-3 py-1 rounded-full">PUEBLA · BETA</span>
        <p className="mt-3 text-sm text-[#666682]">Reporta incidentes y mejora tu ciudad</p>
      </div>

      {/* Form */}
      <div className="mb-8">
        <h2 className="text-xl font-bold text-[#EDEDF0] mb-6">Iniciar sesión</h2>
        {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

        <label htmlFor="login-email" className="block text-[10px] font-bold tracking-widest text-[#52526E] uppercase mb-2">Correo electrónico</label>
        <div className="flex items-center bg-[#111118] border border-[#222230] rounded-xl px-4 h-14 mb-4">
          <svg className="w-4 h-4 text-[#52526E] mr-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
          </svg>
          <input id="login-email" type="email" placeholder="tu@correo.com" value={email}
            onChange={e => setEmail(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleLogin()}
            autoCapitalize="none"
            autoComplete="email"
            className="flex-1 bg-transparent text-[#EDEDF0] text-base outline-none placeholder-[#3A3A50]" />
        </div>

        <label htmlFor="login-password" className="block text-[10px] font-bold tracking-widest text-[#52526E] uppercase mb-2">Contraseña</label>
        <div className="flex items-center bg-[#111118] border border-[#222230] rounded-xl px-4 h-14 mb-6">
          <svg className="w-4 h-4 text-[#52526E] mr-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
          <input id="login-password" type={showPass ? 'text' : 'password'} placeholder="Tu contraseña" value={password}
            onChange={e => setPassword(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleLogin()}
            autoComplete="current-password"
            className="flex-1 bg-transparent text-[#EDEDF0] text-base outline-none placeholder-[#3A3A50]" />
          <button onClick={() => setShowPass(v => !v)} type="button" aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'} className="p-1 text-[#52526E]">
            {showPass
              ? <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
              : <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            }
          </button>
        </div>

        <button onClick={handleLogin} disabled={loading} type="button"
          className="w-full h-14 bg-[#FF6900] rounded-xl font-bold text-white text-base flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(255,105,0,0.4)] active:scale-[0.98] transition-transform disabled:opacity-60">
          {loading
            ? <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            : <>Entrar <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3"/></svg></>
          }
        </button>
        <button onClick={() => navigate('/signup')} type="button" className="w-full mt-5 text-center text-sm text-[#52526E]">
          ¿Sin cuenta? <span className="text-[#FF6900] font-bold">Regístrate</span>
        </button>
      </div>

      {/* Guest */}
      <div className="flex flex-col items-center">
        <div className="flex items-center w-full mb-4">
          <div className="flex-1 h-px bg-[#1A1A26]" />
          <span className="mx-3 text-[10px] font-semibold tracking-widest text-[#2E2E40] uppercase">acceso rápido</span>
          <div className="flex-1 h-px bg-[#1A1A26]" />
        </div>
        <button onClick={() => navigate('/')} type="button"
          className="flex items-center gap-2 border border-[#1E1E2C] rounded-xl px-6 py-3 text-[#666682] text-sm font-semibold">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="4"/><path d="M6 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/>
          </svg>
          Continuar como invitado
        </button>
        <p className="mt-2 text-xs text-[#3A3A50]">Sin cuenta · Reporta de forma anónima</p>
      </div>
    </div>
  );
}
