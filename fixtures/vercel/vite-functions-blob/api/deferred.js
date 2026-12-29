import { waitUntil } from '@vercel/functions';
export default function handler(request) {
  waitUntil(Promise.resolve());
  return new Response('ok');
}
