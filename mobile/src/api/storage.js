import client from './client';

export const uploadPhoto = (file) => {
  const form = new FormData();
  form.append('file', file);
  return client.post('/storage/upload', form).then(r => r.data.url);
};
