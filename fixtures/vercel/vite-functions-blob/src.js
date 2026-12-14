import { upload } from '@vercel/blob/client';
export const uploadFile = file => upload(file.name, file, { access: 'public', handleUploadUrl: '/api/upload' });
