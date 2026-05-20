import axios from 'axios';

const BASE = import.meta.env.VITE_API_BASE ?? '';

const parseAuth = (r) => {
  if (!r.data?.token) throw new Error(r.data?.error ?? 'Respuesta de autenticación inválida');
  return r.data;
};

export const login = (email, password) =>
  axios.post(`${BASE}/api/auth/login`, { email, password }).then(parseAuth);

export const signup = (email, password, full_name) =>
  axios.post(`${BASE}/api/mobile/auth/signup`, { email, password, full_name }).then(parseAuth);
