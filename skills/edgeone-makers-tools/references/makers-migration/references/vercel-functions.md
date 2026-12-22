# Standalone function migration

## Contents

- [Routing and movement](#routing-and-movement)
- [Node Web handlers](#node-web-handlers)
- [VercelRequest and VercelResponse](#vercelrequest-and-vercelresponse)
- [Express](#express)
- [Go and Python](#go-and-python)
- [Edge Runtime](#edge-runtime)
- [Verify behavior](#verify-behavior)

## Routing and movement

This applies to root `api/` functions, not Next `app/api`/`pages/api`, Nuxt
`server/api` or other framework-native routes. Inventory helper files and assets
as well as entries. Move supported functions into `cloud-functions/api/` or
`edge-functions/api/` so `/api/hello` stays `/api/hello`. Do not move them directly
to `cloud-functions/hello.js`, which loses the public prefix.
Check existing target paths, framework routes, rewrites and static output for
collisions before moving anything. Retain unconverted source files as reported
blockers; never delete the entire `api/` directory after a partial migration.

| Vercel source | Target / action |
|---|---|
| `api/hello.ts` Web/Node entry | `cloud-functions/api/hello.ts`, named `onRequest` |
| `api/users/[id].ts` | Same relative route path, params from `context.params` |
| `api/[...path].ts` | Makers catch-all `api/[[path]].ts`; verify root and nested matches |
| Express router | One `cloud-functions/api/[[default]].js`, export app |
| `api/hello.go` | `cloud-functions/api/hello.go`, Go Handler mode |
| `api/hello.py` | `cloud-functions/api/hello.py`, Python handler class |
| Edge Web handler | `edge-functions/api/hello.js`, compatible named handler |
| Assets/helper modules | Move/update imports as needed; no unintended route export |
| PHP/community runtime | No MVP conversion; report exact entry and impact |

Makers `[[param]]` is not a blind spelling replacement for Vercel optional
catch-all `[[...param]]`. Verify zero-segment behavior separately and add an explicit
index route when required. Keep method, query, status, cookies, auth and streaming.
Do not apply Agent-specific parsed-body or SSE conventions to ordinary functions.

## Node Web handlers

```javascript
// Before: api/hello.js (Vercel Web standard)
export function GET(request) {
  return Response.json({ name: new URL(request.url).searchParams.get('name') });
}
```

```javascript
// After: cloud-functions/api/hello.js
export function onRequestGet({ request }) {
  return Response.json({ name: new URL(request.url).searchParams.get('name') });
}
export async function onRequestPost({ request }) {
  const body = await request.json();
  return Response.json({ received: body }, { status: 201 });
}
```

Map exported HTTP methods to `onRequestGet/Post/Put/Patch/Delete/Head/Options`.
For a default Web handler accepting Request, use `onRequest(context)` and pass
`context.request` into the preserved business function. Named entry handlers
return a Web `Response`. Cloud Function request bodies are not pre-parsed.
Read platform variables from `context.env` in named Node Cloud Function handlers.
Preserve framework server/build env access according to its runtime; do not globally replace
`process.env` in framework builds, Go or Python as though they were Agent code.

## VercelRequest and VercelResponse

Convert HTTP plumbing, preserving the underlying business function:

| Vercel Node access | Makers Web access |
|---|---|
| `req.method` | `context.request.method` |
| `req.query` | `new URL(request.url).searchParams`; use `getAll` for repeated values |
| dynamic path parameter in req.query | `context.params` plus query values according to original precedence |
| `req.body` | Parse once with `request.json/text/formData` matching content type |
| `req.headers['x']` | `request.headers.get('x')` |
| `res.status(n).json(body)` | `Response.json(body, { status: n })` |
| `res.setHeader`, cookies | Response Headers, append each `Set-Cookie` |
| `res.write/end` | Preserve streaming with a ReadableStream and abort handling |

```javascript
// cloud-functions/api/echo.js
export async function onRequest({ request }) {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
  }
  const type = request.headers.get('content-type') || '';
  if (!type.includes('application/json')) return new Response('Unsupported media type', { status: 415 });
  let body;
  try { body = await request.json(); }
  catch { return new Response('Invalid JSON', { status: 400 }); }
  return Response.json({ received: body }, { status: 201 });
}
```

No invented universal req/res shim: Node streams, multipart data and repeated
headers need explicit adaptation. Remove `@vercel/node` type imports only when
unused. Preserve signature verification's raw request bytes before parsing.

## Express

```javascript
// cloud-functions/api/[[default]].js
import express from 'express';
const app = express();
app.use(express.json());
app.get('/hello', (req, res) => res.json({ ok: true }));
export default app;
```

Do not call `app.listen()`. The runtime strips the file-system prefix; preserve
`/api/hello` externally but `/hello` inside this mounted app. If the old app already
defines `/api/*`, adjust only the mounting prefix so it is not doubled or stripped
twice. Preserve middleware order, body size, cookies, errors and authorization.

## Go and Python

Go Vercel `package handler` plus exported `func Handler(w http.ResponseWriter,
r *http.Request)` maps directly to Handler mode. Move the file and assets/imports,
keep `go.mod/go.sum`, and test a cross-compiled Makers build. A framework `package
main` has a different mounting contract; consult the Go capability through the
entrypoint. Do not mix Handler/framework modes or add Node-style context access.

Python Vercel `class handler(BaseHTTPRequestHandler)` maps directly to Cloud
Function Handler mode. Keep lowercase class name, `do_GET/do_POST`, request bytes,
headers and responses. Move `requirements.txt` to the supported project/root or
`cloud-functions/` location without losing pinned dependencies. Flask/FastAPI
instances keep their WSGI/ASGI entry and runtime prefix behavior; no Agent
`async def handler(ctx)` conversion. Do not start a standalone HTTP server.

## Edge Runtime

For a Web-compatible standalone Vercel Edge handler, move to `edge-functions/api/`
and export `onRequest(context)` or a method handler. Remove the Vercel runtime
declaration only after confirming the target dependencies use Web APIs.
Edge Functions are a lightweight V8 runtime: Node built-ins, native modules,
Express and Makers Blob SDK cannot be imported. A dependency that needs Node
requires an approved Cloud Function move, not a silent runtime change.

Non-Next `middleware.ts` and `@vercel/functions.waitUntil` are outside this MVP.
Inventory every helper import, including geography/IP/OIDC and background tasks.
Do not discard background work or change it to awaited foreground work without
an explicit behavior decision. Next middleware remains framework-native.

## Verify behavior

Test original and migrated public paths, representative valid/invalid bodies,
repeated query values, dynamic and catch-all parameters, headers/cookies, CORS,
auth rejection, business errors and stream completion/cancellation. Check bundled
local files and relative imports after the move. Function bytes must respect the
current platform limits (Cloud Function body limit 6 MB); move large uploads to
direct storage rather than proxying them through a function. Preview verification
must establish function entry recognition, not just successful local dev.
