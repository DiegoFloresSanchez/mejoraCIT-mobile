import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function SignupScreen() {
  const navigate = useNavigate();
  const { signup } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  const handleSignup = async () => {
    if (!fullName || !email || !password) { setError('Todos los campos son obligatorios.'); return; }
    if (password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return; }
    setLoading(true); setError('');
    try { await signup(email, password, fullName); navigate('/'); }
    catch (err) { setError(err.response?.data?.error ?? err.message ?? 'Error al registrar. Intenta de nuevo.'); }
    finally { setLoading(false); }
  };

  const iconUser = <svg className="w-4 h-4 text-[#52526E] mr-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/></svg>;
  const iconMail = <svg className="w-4 h-4 text-[#52526E] mr-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>;
  const iconLock = <svg className="w-4 h-4 text-[#52526E] mr-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>;

  return (
    <div className="min-h-screen bg-[#09090F] px-6 overflow-y-auto"
      style={{ paddingTop: 'max(48px, env(safe-area-inset-top))', paddingBottom: 'max(48px, env(safe-area-inset-bottom))' }}>
      <h1 className="text-3xl font-extrabold text-[#EDEDF0] tracking-tight mb-2">Crea tu cuenta</h1>
      <p className="text-sm text-[#52526E] mb-9">Registra reportes y sigue el estado de tus folios</p>
      {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

      <label htmlFor="signup-name" className="block text-[10px] font-bold tracking-widest text-[#52526E] uppercase mb-2">Nombre completo</label>
      <div className="flex items-center bg-[#111118] border border-[#222230] rounded-xl px-4 h-14 mb-4">
        {iconUser}
        <input id="signup-name" type="text" placeholder="Tu nombre" value={fullName} onChange={e => setFullName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSignup()}
          autoComplete="name"
          className="flex-1 bg-transparent text-[#EDEDF0] text-base outline-none placeholder-[#3A3A50]" />
      </div>

      <label htmlFor="signup-email" className="block text-[10px] font-bold tracking-widest text-[#52526E] uppercase mb-2">Correo electrónico</label>
      <div className="flex items-center bg-[#111118] border border-[#222230] rounded-xl px-4 h-14 mb-4">
        {iconMail}
        <input id="signup-email" type="email" placeholder="tu@correo.com" value={email} onChange={e => setEmail(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSignup()}
          autoCapitalize="none"
          autoComplete="email"
          className="flex-1 bg-transparent text-[#EDEDF0] text-base outline-none placeholder-[#3A3A50]" />
      </div>

      <label htmlFor="signup-password" className="block text-[10px] font-bold tracking-widest text-[#52526E] uppercase mb-2">Contraseña</label>
      <div className="flex items-center bg-[#111118] border border-[#222230] rounded-xl px-4 h-14 mb-8">
        {iconLock}
        <input id="signup-password" type={showPass ? 'text' : 'password'} placeholder="Mínimo 8 caracteres" value={password}
          onChange={e => setPassword(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSignup()}
          autoComplete="new-password"
          className="flex-1 bg-transparent text-[#EDEDF0] text-base outline-none placeholder-[#3A3A50]" />
        <button onClick={() => setShowPass(v => !v)} type="button" aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'} className="p-1 text-[#52526E]">
          {showPass
            ? <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
            : <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          }
        </button>
      </div>

      <button onClick={handleSignup} disabled={loading} type="button"
        className="w-full h-14 bg-[#FF6900] rounded-xl font-bold text-white text-base flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(255,105,0,0.4)] active:scale-[0.98] transition-transform disabled:opacity-60">
        {loading
          ? <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          : <>Crear cuenta <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg></>
        }
      </button>
      <button onClick={() => navigate('/login')} type="button" className="w-full mt-6 text-center text-sm text-[#52526E]">
        ¿Ya tienes cuenta? <span className="text-[#FF6900] font-bold">Inicia sesión</span>
      </button>
    </div>
  );
}
