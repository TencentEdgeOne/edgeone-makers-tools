export const runtime = 'edge';
export default function handler(request) { return new Response(new URL(request.url).pathname); }
