# Vercel Blob migration

## Contents

- [Choose retain or migrate](#choose-retain-or-migrate)
- [API and URL mapping](#api-and-url-mapping)
- [Binary-safe read route](#binary-safe-read-route)
- [Client direct upload](#client-direct-upload)
- [User-run data copy](#user-run-data-copy)
- [Copy script template](#copy-script-template)
- [Verification and rollback](#verification-and-rollback)

## Choose retain or migrate

Ask once after inventory: retain Vercel Blob (minimal change, existing bill/token)
or migrate eligible public objects (code changes, user-run copy and URL mapping).
Reapply an existing explicit choice. Identify every server import, client upload,
stored URL, access mode, object-size requirement and callback.

Default to **retain** for Next.js/Nuxt framework server code: Makers Blob credentials
are injected into supported Cloud Functions, not necessarily framework server
bundles. External-token access is a separate credential/billing design, not an
automatic workaround. Retain `@vercel/blob` and securely provision
`BLOB_READ_WRITE_TOKEN`; never put it into client env or generated config.

Eligible automatic migration is public Blob used from standalone Node functions.
Private Blob, unsupported operations, required function reads of files over 6 MB,
and framework server use are outside the automatic MVP. Large direct uploads can
bypass the function, but that alone does not make their download/read path supported.
Do not convert private objects into a public read route or remove upload auth.

## API and URL mapping

Use a compatible `@edgeone/pages-blob >= 0.0.21` in Cloud Functions and
`getStore({ name: 'uploads', consistency: 'strong' })`. Public `.url` is not returned
by `set`; return an application read URL plus a key. Keep naming policy explicit.

| Vercel API | Makers conversion |
|---|---|
| `put(pathname, body, options)` | `store.set(key, body)`; return `{ key, url: readUrl(key) }` |
| `del(url/pathnames)` | Map URL to recorded key, then `store.delete(key)` |
| `list({ prefix, cursor, limit })` | `store.list({ prefix, cursor, limit, paginate: false })`; adapt response schema |
| `head(url)` | `store.getMetadata(key)`; sizes/extra fields are not automatically equivalent |
| `upload` / `handleUpload` from client SDK | Server-authorized `createUploadUrl` + browser PUT + completion logic |
| `copy`, multipart, private access | No automatic MVP equivalent; report usage |
| `addRandomSuffix`, `allowOverwrite: false` | Preserve unique-key policy; `onlyIfNew` is not an enforced write lock |
| `contentType` | Preserve via signed upload and verified object metadata; `set` options do not accept it |
| `cacheControlMaxAge` | Explicit compatible `cacheControl` option after reviewing units/policy |

Do not infer key from a public URL with `split('/').pop()`; paths may be nested,
encoded or randomly suffixed. Use the URL mapping from data copy. Do not cache
signed upload URLs as permanent public URLs. Preserve code that stores pathname,
size, content type or upload timestamps; add explicit metadata when target API
does not return them. Binary bytes need arrayBuffer/blob/stream reads, not text.

```javascript
function readUrl(key) {
  return `/api/blob-read?key=${encodeURIComponent(key)}`;
}
```

## Binary-safe read route

This example is for already-public objects and their approved public read prefix.
For app-authorized objects preserve the existing access check before either SDK call.

```javascript
// cloud-functions/api/blob-read.js
import { getStore } from '@edgeone/pages-blob';
export async function onRequest({ request }) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405 });
  const key = new URL(request.url).searchParams.get('key');
  if (!key || !key.startsWith('public/') || key.includes('..')) return new Response('Invalid key', { status: 400 });
  const store = getStore({ name: 'uploads', consistency: 'strong' });
  const metadata = await store.getMetadata(key);
  if (!metadata) return new Response('Not found', { status: 404 });
  const headers = new Headers({
    'Content-Type': metadata.contentType || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': metadata.cacheControl || 'no-cache',
  });
  if (metadata.etag) headers.set('ETag', metadata.etag);
  if (request.method === 'HEAD') return new Response(null, { headers });
  const bytes = await store.get(key, { type: 'arrayBuffer' });
  if (bytes === null) return new Response('Not found', { status: 404 });
  return new Response(bytes, { headers });
}
```

Reserve the route before adding a SPA fallback. Keep the original application's
content-disposition/CORS/cache/range/conditional-request requirements when present;
this minimal route does not implement all of them. Untrusted HTML/SVG may require
attachment disposition or a separate origin, preserving the original access model.
Inventory metadata/size before enabling a function read path; do not claim support
for required >6 MB downloads through this route.

## Client direct upload

Replace `@vercel/blob/client` with two steps: an authenticated existing server route
validates user, filename/content type/size policy and creates a unique allowed key;
then the browser PUTs bytes directly to the signed URL. Keep the policy and audit
behavior of `onBeforeGenerateToken` and `onUploadCompleted`; do not drop callbacks.
The authorization helper is application-specific and must be preserved, not invented.

```javascript
// Inside the existing authorized Cloud Function upload handler
const key = `public/${crypto.randomUUID()}`;
const signed = await store.createUploadUrl(key, {
  expireSeconds: 300,
  contentType: validatedContentType,
});
return Response.json({ ...signed, readUrl: readUrl(key) });
```

```javascript
// Browser: keep existing file validation and authenticated signing request
const response = await fetch('/api/upload-url', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: file.name, contentType: file.type, size: file.size }),
});
if (!response.ok) throw new Error('Upload authorization failed');
const signed = await response.json();
const uploaded = await fetch(signed.url, {
  method: 'PUT', body: file, headers: { 'Content-Type': file.type },
});
if (!uploaded.ok) throw new Error('Upload failed');
// Persist signed.key / signed.readUrl through the original completion flow,
// verifying object existence/metadata server-side before marking it complete.
```

Size supplied by a browser is not proof of actual uploaded size. If the original
system enforces quotas/type checks beyond the signed Content-Type, preserve verified
post-upload validation or report that design as pending. A bearer URL is temporary
authorization: do not put signed query strings in reports, logs or permanent maps.

## User-run data copy

Generate a project-local script, not a deployed function, for the user to run.
Declare SDK dependencies without bundling credentials. Never execute it on their
behalf as part of migration. The script and `blob-url-map.json` contain no tokens.
Use the Vercel `list` API and Makers external `getStore({ name, projectId, token,
consistency: 'strong' })` with values read from securely injected environment.
Do not reuse deployment credential caches or collect token values in chat.

The generated script must implement this contract:

1. Default to dry-run. An explicit `--apply` enables writes; verify selected source
   store, target project/namespace and object scope. Never delete source objects.
2. Page through all Vercel results using `hasMore/cursor`; handle empty pages and
   error on a repeated/missing cursor. Restrict source fetches to reviewed public
   Blob hosts, rejecting arbitrary hosts or unexpected cross-host redirects.
3. Preserve each pathname with a documented prefix (for example `public/`), bytes,
   content type and required metadata. Reject private or over-limit read objects.
   Use signed PUT when content type must be preserved; `store.set` alone does not
   accept a `contentType` option. Check HTTP responses and retry only transient errors.
4. Keep a checkpoint of safe object metadata and hashes. On resume, verify target
   bytes/hash before skipping; an existing key alone is not proof of a completed
   copy. A conflicting target is a stop, not overwrite. `onlyIfNew` is unenforced.
5. Write URL-map rows atomically only after verified copy:
   `{ sourceUrl, targetKey, targetUrl, size, sha256, contentType, status }`.
   URLs are stable application reads, not signed links or credentials. Dry-run
   rows are explicitly `planned` and cannot be used as a completed migration map.
6. Report aggregate counts and safe key/status errors only. Raw SDK/network
   exceptions can contain tokens/URLs; sanitize or replace them. Exit nonzero for
   failed/incomplete copy and retain checkpoints for user-reviewed retry.

Inventory persisted Blob URLs in application data. The map describes their
replacement; generating it does not update databases or production consumers.
Provide a user-run reviewed transformation when necessary and require a backup
before that separate operation. Freeze writes or use a user-approved final delta
copy before cutover so new objects are not lost.

## Copy script template

Generate `scripts/copy-vercel-blob.mjs` from this template after Blob migration is
approved. It uses the two declared SDKs, has a dry-run default, persists a safe
map and verifies bytes. User-supplied environment is injected privately, not
written into the script. Run only by the user with Node 20+:
`node scripts/copy-vercel-blob.mjs` (plan), then the same command with `--apply`.
Coordinate exclusive target writes/freeze first; the SDK provides no atomic lock.
This template covers objects up to 6 MB for the function-read path above. Extend
only with reviewed application requirements, not by dropping the size/access gates.

```javascript
// vercel-blob-copy:start
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const LIMIT = 6 * 1024 * 1024;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function safePublicUrl(raw) {
  const u = new URL(raw);
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash
      || !/^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/.test(u.hostname)) {
    throw new Error('Source must be a reviewed public Blob URL without credentials');
  }
  return u.href;
}
async function boundedBytes(response) {
  if (!response.ok || !response.body) throw new Error('Blob transfer HTTP failure');
  const length = Number(response.headers.get('content-length'));
  if (length > LIMIT) throw new Error('Object exceeds function-read MVP limit');
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > LIMIT) throw new Error('Object exceeds function-read MVP limit');
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
async function transient(operation) {
  for (let attempt = 0; ; attempt++) {
    const response = await operation();
    if (!(response.status === 429 || response.status >= 500) || attempt === 2) return response;
    await response.body?.cancel();
    await new Promise(resolve => setTimeout(resolve, 250 * 2 ** attempt));
  }
}
export async function copyBlobs({ list, store, fetchImpl = fetch, apply = false,
  origin, sourcePrefix = '', mapPath = 'blob-url-map.json' }) {
  const base = new URL(origin);
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password
      || base.search || base.hash || base.pathname !== '/') throw new Error('Use the verified application origin');
  let map = [];
  try { map = JSON.parse(await fs.readFile(mapPath, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw new Error('Invalid URL map'); }
  if (!Array.isArray(map)) throw new Error('Invalid URL map');
  // Never echo an untrusted pre-existing map; persist only validated safe rows.
  const allowed = ['sourceUrl', 'targetKey', 'targetUrl', 'size', 'sha256', 'contentType', 'status'];
  for (const row of map) {
    if (!row || Object.keys(row).some(k => !allowed.includes(k))) throw new Error('Invalid URL map');
    safePublicUrl(row.sourceUrl);
    if (!['planned', 'verified'].includes(row.status) || !/^public\//.test(row.targetKey)
        || !Number.isFinite(row.size) || row.size < 0 || row.size > LIMIT
        || typeof row.contentType !== 'string' || /[\r\n]/.test(row.contentType)
        || (row.status === 'verified' && !/^[a-f0-9]{64}$/.test(row.sha256))) throw new Error('Invalid URL map');
    const expected = new URL(`/api/blob-read?key=${encodeURIComponent(row.targetKey)}`, base).href;
    if (row.targetUrl !== expected) throw new Error('URL map belongs to a different target');
  }
  const rows = new Map(map.map(row => [row.sourceUrl, row]));
  const seenCursors = new Set();
  let cursor, count = 0;
  async function save() {
    const temp = `${mapPath}.${process.pid}.tmp`;
    await fs.writeFile(temp, JSON.stringify([...rows.values()], null, 2) + '\n', { mode: 0o600 });
    await fs.rename(temp, mapPath);
  }
  do {
    const page = await list({ prefix: sourcePrefix, cursor, limit: 1000 });
    if (!Array.isArray(page.blobs)) throw new Error('Invalid source listing');
    for (const blob of page.blobs) {
      const sourceUrl = safePublicUrl(blob.url);
      if (blob.access === 'private' || !Number.isFinite(blob.size) || blob.size < 0 || blob.size > LIMIT) {
        throw new Error('Object outside public function-read MVP');
      }
      if (typeof blob.pathname !== 'string' || !blob.pathname || blob.pathname.split('/').includes('..')
          || !blob.pathname.startsWith(sourcePrefix)) throw new Error('Invalid object path');
      const targetKey = `public/${blob.pathname}`;
      const targetUrl = new URL(`/api/blob-read?key=${encodeURIComponent(targetKey)}`, base).href;
      if ([...rows.values()].some(r => r.sourceUrl !== sourceUrl && r.targetKey === targetKey)) throw new Error('Target key collision');
      const row = { sourceUrl, targetKey, targetUrl, size: blob.size,
        contentType: blob.contentType || 'application/octet-stream', status: 'planned' };
      if (apply) {
        const response = await transient(() => fetchImpl(sourceUrl, { redirect: 'error' }));
        const bytes = await boundedBytes(response);
        if (bytes.byteLength !== blob.size) throw new Error('Source size changed');
        row.sha256 = sha256(bytes);
        row.contentType = response.headers.get('content-type') || row.contentType;
        const metadata = await store.getMetadata(targetKey);
        if (metadata) {
          const existing = await store.get(targetKey, { type: 'arrayBuffer' });
          if (existing === null || sha256(Buffer.from(existing)) !== row.sha256
              || metadata.contentType !== row.contentType) throw new Error('Conflicting target object');
        } else {
          const signed = await store.createUploadUrl(targetKey, { expireSeconds: 300, contentType: row.contentType });
          const put = await transient(() => fetchImpl(signed.url, {
            method: 'PUT', body: bytes, redirect: 'error', headers: { 'Content-Type': row.contentType },
          }));
          if (!put.ok) throw new Error('Target upload failed');
          await put.body?.cancel();
          const written = await store.get(targetKey, { type: 'arrayBuffer' });
          const finalMetadata = await store.getMetadata(targetKey);
          if (written === null || sha256(Buffer.from(written)) !== row.sha256
              || finalMetadata?.contentType !== row.contentType) throw new Error('Target verification failed');
        }
        row.status = 'verified';
      }
      // A new dry-run never demotes an already verified checkpoint.
      if (apply || rows.get(sourceUrl)?.status !== 'verified') rows.set(sourceUrl, row);
      await save(); count++;
    }
    if (!page.hasMore) break;
    if (!page.cursor || seenCursors.has(page.cursor)) throw new Error('Source pagination did not advance');
    seenCursors.add(page.cursor); cursor = page.cursor;
  } while (true);
  return { mode: apply ? 'apply' : 'dry-run', processed: count, verified: [...rows.values()].filter(r => r.status === 'verified').length };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const apply = process.argv.includes('--apply');
    const { list } = await import('@vercel/blob');
    let store;
    if (apply) {
      const { getStore } = await import('@edgeone/pages-blob');
      if (!process.env.MAKERS_PROJECT_ID || !process.env.MAKERS_API_TOKEN) throw new Error('Target credentials required');
      store = getStore({ name: process.env.MAKERS_BLOB_STORE || 'uploads', consistency: 'strong',
        projectId: process.env.MAKERS_PROJECT_ID, token: process.env.MAKERS_API_TOKEN });
    }
    if (!process.env.BLOB_READ_WRITE_TOKEN || !process.env.APP_ORIGIN) throw new Error('Source credentials and target origin required');
    const result = await copyBlobs({ list: options => list({ ...options, token: process.env.BLOB_READ_WRITE_TOKEN }),
      store, apply, origin: process.env.APP_ORIGIN, sourcePrefix: process.env.BLOB_SOURCE_PREFIX || '',
      mapPath: path.resolve('blob-url-map.json') });
    console.log(JSON.stringify(result));
  } catch { console.error('Blob copy incomplete; inspect safe status locally, retain source and checkpoint.'); process.exitCode = 1; }
}
// vercel-blob-copy:end
```

## Verification and rollback

Verify a binary round-trip byte-for-byte, content type, missing object, listing
pagination, nested/encoded keys, signed-upload rejection/expiry and preserved
authorization. Test both preview server routes and browser CORS. Retain-mode tests
must prove Vercel Blob still works from the preview using safely provisioned env.

Report code migration, generated copy script and user-verified data copy separately.
Retain source Blob and URL references until user verification and cutover are complete.
Rollback reverts reviewed code/config and restores the original URL references;
do not automatically delete target namespaces or change DNS.
