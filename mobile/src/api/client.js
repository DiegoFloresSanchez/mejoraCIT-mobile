import axios from 'axios';

const BASE = import.meta.env.VITE_API_BASE ?? '';

const client = axios.create({ baseURL: `${BASE}/api/mobile` });

client.interceptors.request.use(cfg => {
  const token = localStorage.getItem('token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export default client;
