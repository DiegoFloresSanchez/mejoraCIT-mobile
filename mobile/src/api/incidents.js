import client from './client';

export const listIncidents    = ()         => client.get('/incidents').then(r => r.data);
export const listMyIncidents  = ()         => client.get('/incidents?my=true').then(r => r.data);
export const createIncident   = (data)     => client.post('/incidents', data).then(r => r.data);
export const voteIncident     = (id, type) => client.post(`/incidents/${id}/vote`, { vote_type: type }).then(r => r.data);
