import { createContext, useContext, useState } from 'react';
import { login as apiLogin, signup as apiSignup } from '../api/auth';

const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [user, setUser]   = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
  });

  const save = (t, u) => {
    localStorage.setItem('token', t);
    localStorage.setItem('user', JSON.stringify(u));
    setToken(t); setUser(u);
  };

  const login  = async (email, password)            => { const d = await apiLogin(email, password);             save(d.token, d.user); };
  const signup = async (email, password, full_name) => { const d = await apiSignup(email, password, full_name); save(d.token, d.user); };
  const logout = () => { localStorage.removeItem('token'); localStorage.removeItem('user'); setToken(null); setUser(null); };

  return <Ctx.Provider value={{ token, user, login, signup, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
