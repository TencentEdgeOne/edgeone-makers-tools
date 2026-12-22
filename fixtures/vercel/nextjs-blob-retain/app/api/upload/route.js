import { put } from '@vercel/blob';
export async function POST(request) {
  const blob = await put('example.txt', await request.text(), { access: 'public' });
  return Response.json({ url: blob.url, origin: process.env.VERCEL_URL });
}
