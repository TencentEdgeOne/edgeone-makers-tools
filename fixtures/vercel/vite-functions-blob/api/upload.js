import { put } from '@vercel/blob';
export async function POST(request) {
  return Response.json(await put('public/example.txt', await request.text(), { access: 'public' }));
}
