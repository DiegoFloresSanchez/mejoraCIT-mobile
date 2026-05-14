import axios from 'axios';

const BASE = import.meta.env.VITE_API_BASE ?? '';

export const login = (email, password) =>
  axios.post(`${BASE}/api/auth/login`, { email, password }).then(r => r.data);

export const signup = (email, password, full_name) =>
  axios.post(`${BASE}/api/mobile/auth/signup`, { email, password, full_name }).then(r => r.data);
