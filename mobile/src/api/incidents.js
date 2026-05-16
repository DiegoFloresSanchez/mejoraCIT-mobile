import client from './client';

export const listIncidents    = ()         => client.get('/incidents').then(r => r.data);
export const listMyIncidents  = ()         => client.get('/incidents?my=true').then(r => r.data);
export const createIncident   = (data)     => client.post('/incidents', data).then(r => r.data);
export const voteIncident     = (id, type) => client.post(`/incidents/${id}/vote`, { vote_type: type }).then(r => r.data);
export const listComments     = (id)       => client.get(`/incidents/${id}/comments`).then(r => r.data);
export const addComment       = (id, body) => client.post(`/incidents/${id}/comments`, { body }).then(r => r.data);
export const updateIncident   = (id, data) => client.patch(`/incidents/${id}`, data).then(r => r.data);
export const deleteIncident   = (id)       => client.delete(`/incidents/${id}`).then(r => r.data);
export const fetchStats       = ()         => client.get('/stats').then(r => r.data);
