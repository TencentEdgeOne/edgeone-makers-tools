import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { findBrokenLinks, findDeepReferenceLinks, findMissingTocs, findOversizedFiles } from './lib/skill-graph.mjs';

const repo = fileURLToPath(new URL('..', import.meta.url));
// WorkBuddy flat layout: references/makers-migration-<name>.md, entry references/makers-migration.md
const capability = path.join(repo, 'skills/edgeone-makers-tools/references');
const read = name => fs.readFileSync(path.join(capability, name === 'SKILL.md' ? 'makers-migration.md' : `makers-migration-${name.replace(/^references\//, '')}`), 'utf8');
function block(text, marker) {
  const content = text.match(new RegExp(`// ${marker}:start\\n([\\s\\S]*?)// ${marker}:end`))?.[1];
  assert.ok(content, `Executable ${marker} block exists`);
  return content;
}
const scanner = await import(`data:text/javascript;base64,${Buffer.from(block(read('references/vercel-inventory.md'), 'vercel-inventory')).toString('base64')}`);
const copier = await import(`data:text/javascript;base64,${Buffer.from(block(read('references/vercel-blob.md'), 'vercel-blob-copy')).toString('base64')}`);

function snapshot(root) {
  const result = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else result.push([path.relative(root, full), fs.lstatSync(full).isSymbolicLink() ? fs.readlinkSync(full)
        : createHash('sha256').update(fs.readFileSync(full)).digest('hex')]);
    }
  }
  walk(root); return result.sort();
}

const fixtures = path.join(repo, 'fixtures/vercel');
const acceptance = JSON.parse(fs.readFileSync(path.join(fixtures, 'acceptance.json'), 'utf8'));
for (const [name, expected] of Object.entries(acceptance)) {
  test(`inventory classifies ${name} without modifying it`, () => {
    const root = path.join(fixtures, name), before = snapshot(root);
    const inventory = scanner.scanProject(root);
    assert.equal(inventory.packages[0].framework, expected.framework);
    const kinds = new Set(inventory.findings.map(f => f.kind));
    for (const kind of expected.required) assert.ok(kinds.has(kind), `${name}: ${kind} was detected`);
    assert.deepEqual(inventory.coverage.gaps, []);
    assert.deepEqual(snapshot(root), before);
  });
}

test('inventory reveals names and evidence without leaking source, config or env secret values', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vercel-secrets-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const sentinel = 'SENTINEL_PRIVATE_VALUE_NEVER_OUTPUT';
  fs.writeFileSync(path.join(root, '.env.local'), `TOKEN="${sentinel}"\nexport MULTILINE="first\n${sentinel}"\n`);
  fs.writeFileSync(path.join(root, 'vercel.json'), JSON.stringify({ env: { TOKEN: sentinel }, unknown: sentinel }));
  fs.writeFileSync(path.join(root, 'source.ts'), `const secret = '${sentinel}'; const x = process.env.VERCEL_URL;`);
  fs.mkdirSync(path.join(root, '.vercel'));
  fs.writeFileSync(path.join(root, '.vercel/project.json'), JSON.stringify({ token: sentinel }));
  const before = snapshot(root), output = scanner.scanProject(root);
  assert.deepEqual(output.envNames, ['MULTILINE', 'TOKEN', 'VERCEL_URL']);
  assert.ok(!JSON.stringify(output).includes(sentinel));
  assert.deepEqual(snapshot(root), before);
});

test('inventory never executes configs and reports large, symlink and malformed inputs', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vercel-coverage-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'vercel.ts'), 'throw new Error("CONFIG_MUST_NOT_EXECUTE");');
  fs.writeFileSync(path.join(root, 'vercel.json'), '{broken');
  fs.writeFileSync(path.join(root, 'huge.ts'), 'x'.repeat(2 * 1024 * 1024 + 1));
  fs.symlinkSync('vercel.ts', path.join(root, 'alias.ts'));
  const result = scanner.scanProject(root);
  assert.ok(result.findings.some(f => f.kind === 'dynamic-vercel-config'));
  assert.ok(result.findings.some(f => f.kind === 'unparsed-config-review'));
  assert.deepEqual(new Set(result.coverage.gaps.map(g => g.reason)), new Set(['over-2MiB', 'symlink-not-followed']));
});

test('inventory identifies unsupported API runtimes before excluding their file contents', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vercel-unsupported-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'api'));
  for (const name of ['legacy.php', 'service.rb', 'asset.png']) {
    fs.writeFileSync(path.join(root, 'api', name), 'PRIVATE_BODY_NOT_OUTPUT');
  }
  fs.writeFileSync(path.join(root, 'ignored.php'), 'unrelated file');
  const before = snapshot(root), output = scanner.scanProject(root);
  assert.deepEqual(output.findings.filter(f => f.kind === 'api-asset-or-unsupported-runtime').map(f => f.file),
    ['api/asset.png', 'api/legacy.php', 'api/service.rb']);
  assert.deepEqual(output.coverage.gaps, ['api/asset.png', 'api/legacy.php', 'api/service.rb']
    .map(file => ({ file, reason: 'unscanned-api-file' })));
  assert.ok(!JSON.stringify(output).includes('PRIVATE_BODY_NOT_OUTPUT'));
  assert.deepEqual(snapshot(root), before);
});

test('inventory excludes assignment-looking lines inside quoted multiline dotenv values', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vercel-dotenv-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, '.env'), [
    '# COMMENT=not-a-variable', 'export MULTILINE="first', 'NOT_AN_ENV=inside-string', 'last"',
    "SINGLE='first", 'NOT_SINGLE=inside-string', "last'", 'BACKTICK=`first', 'NOT_BACKTICK=inside-string', 'last`',
    'ESCAPED="first\\"', 'NOT_ESCAPED=inside-string', 'last"', 'EMPTY=', 'AFTER=ok',
    'INLINE=unquoted # "comment quote', 'FINAL=ok',
  ].join('\r\n'));
  const before = snapshot(root), output = scanner.scanProject(root);
  assert.deepEqual(output.envNames, ['AFTER', 'BACKTICK', 'EMPTY', 'ESCAPED', 'FINAL', 'INLINE', 'MULTILINE', 'SINGLE']);
  assert.deepEqual(output.coverage.gaps, []);
  assert.deepEqual(snapshot(root), before);
  fs.writeFileSync(path.join(root, '.env'), 'OPEN="first\nNOT_REAL=still-value');
  const malformed = scanner.scanProject(root);
  assert.deepEqual(malformed.envNames, ['OPEN']);
  assert.deepEqual(malformed.coverage.gaps, [{ file: '.env', reason: 'unterminated-env-quote' }]);
});

test('inventory CLI supports stdin execution and importing does not run the scanner', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vercel-inventory-cli-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'vercel.json'), '{}');
  const code = block(read('references/vercel-inventory.md'), 'vercel-inventory');
  const direct = spawnSync(process.execPath, ['--input-type=module', '-', root], { input: code, encoding: 'utf8' });
  assert.equal(direct.status, 0, direct.stderr);
  assert.ok(JSON.parse(direct.stdout).findings.some(f => f.kind === 'vercel-config'));
  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  const imported = spawnSync(process.execPath, ['--input-type=module', '-', root], {
    input: `await import(${JSON.stringify(url)});`, encoding: 'utf8',
  });
  assert.equal(imported.status, 0, imported.stderr);
  assert.equal(imported.stdout, '');
});

// These six advisory declarations replace the retired write-hook contract.
// They are migration review signals, not automatic blockers for unrelated code.
const patterns = [...read('SKILL.md').matchAll(/^  - pattern: (".*")$/gm)].map(m => new RegExp(JSON.parse(m[1])));
const cases = [
  ['import adapter from "@astrojs/vercel"', 'import adapter from "@edgeone/astro"'],
  ['async redirects() { return []; }', 'const redirection = "/new";'],
  ['export const runtime = "edge";', 'export function onRequest({ request }) {}'],
  ['process.env.NEXT_PUBLIC_VERCEL_URL', 'process.env.NEXT_PUBLIC_APP_ORIGIN'],
  ['import { upload } from "@vercel/blob/client"', 'import { getStore } from "@edgeone/pages-blob"'],
  ['waitUntil(task)', 'await task'],
];
cases.forEach(([hit, miss], index) => test(`migration review rule ${index + 1} detects residual usage and accepts its target`, () => {
  assert.equal(patterns.length, 6);
  assert.ok(patterns[index].test(hit));
  assert.ok(!patterns[index].test(miss));
}));

function functionExample(name, containing) {
  const text = read(name);
  const code = [...text.matchAll(/```javascript\n([\s\S]*?)```/g)].find(m => m[1].includes(containing))?.[1];
  assert.ok(code);
  return code;
}
test('documented Node migration preserves query behavior, method, status and invalid-body response', async () => {
  const web = functionExample('references/vercel-functions.md', '// After: cloud-functions/api/hello.js');
  const mod = await import(`data:text/javascript;base64,${Buffer.from(web).toString('base64')}`);
  const get = mod.onRequestGet({ request: new Request('https://fixture.test/api/hello?name=test') });
  assert.deepEqual(await get.json(), { name: 'test' });
  const post = await mod.onRequestPost({ request: new Request('https://fixture.test/api/hello', { method: 'POST', body: '{"test":true}' }) });
  assert.equal(post.status, 201);
  assert.deepEqual(await post.json(), { received: { test: true } });
  const echo = functionExample('references/vercel-functions.md', '// cloud-functions/api/echo.js');
  const handler = (await import(`data:text/javascript;base64,${Buffer.from(echo).toString('base64')}`)).onRequest;
  for (const [method, headers, body, expected] of [
    ['GET', {}, undefined, 405], ['POST', {}, 'hello', 415],
    ['POST', { 'Content-Type': 'application/json' }, '{bad', 400],
    ['POST', { 'Content-Type': 'application/json' }, '{"hello":"world"}', 201],
  ]) assert.equal((await handler({ request: new Request('https://fixture.test/api/echo', { method, headers, body }) })).status, expected);
});

test('documented Blob read returns exact binary bytes and preserves metadata, HEAD and errors', async () => {
  const code = functionExample('references/vercel-blob.md', '// cloud-functions/api/blob-read.js')
    .replace(/import \{ getStore \} from '@edgeone\/pages-blob';/, '')
    .replace('export async function onRequest', 'async function onRequest');
  const bytes = new Uint8Array([0, 128, 255, 13, 10]);
  const calls = [];
  const store = {
    getMetadata: async key => key === 'public/missing' ? null : { contentType: 'image/png', etag: 'hash', cacheControl: 'no-cache' },
    get: async (key, opts) => { calls.push(opts); return bytes.buffer; },
  };
  const handler = new Function('getStore', `${code}; return onRequest;`)(options => {
    assert.equal(options.consistency, 'strong'); return store;
  });
  const request = (key, method = 'GET') => ({ request: new Request(`https://fixture.test/api/blob-read?key=${encodeURIComponent(key)}`, { method }) });
  const response = await handler(request('public/image.png'));
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(response.headers.get('etag'), 'hash');
  assert.deepEqual(calls, [{ type: 'arrayBuffer' }]);
  assert.equal((await handler(request('public/image.png', 'HEAD'))).body, null);
  assert.equal((await handler(request('private/image.png'))).status, 400);
  assert.equal((await handler(request('public/missing'))).status, 404);
});

function copyFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vercel-copy-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bytes = new Uint8Array([0, 255, 128, 13, 10]);
  const url = 'https://fixture.public.blob.vercel-storage.com/folder/image.png';
  const blob = { url, pathname: 'folder/image.png', size: bytes.length, contentType: 'image/png' };
  const objects = new Map(), uploads = [];
  const store = {
    getMetadata: async key => objects.has(key) ? { contentType: objects.get(key).contentType } : null,
    get: async key => objects.get(key)?.bytes.buffer ?? null,
    createUploadUrl: async (key, opts) => ({ url: `https://upload.fixture.test/${encodeURIComponent(key)}?signature=PRIVATE_SIGNATURE`, key, ...opts }),
  };
  const fetchImpl = async (input, options) => {
    if (input === url) { assert.equal(options.redirect, 'error'); return new Response(bytes, { headers: { 'Content-Type': 'image/png' } }); }
    assert.equal(options.method, 'PUT');
    const key = decodeURIComponent(new URL(input).pathname.slice(1));
    objects.set(key, { bytes: new Uint8Array(options.body), contentType: options.headers['Content-Type'] });
    uploads.push(key); return new Response(null, { status: 200 });
  };
  const options = { origin: 'https://preview.fixture.test', mapPath: path.join(root, 'blob-url-map.json'),
    list: async () => ({ blobs: [blob], hasMore: false }), store, fetchImpl };
  return { bytes, blob, objects, uploads, options };
}

test('copy template dry-run avoids target writes and apply verifies bytes with a resumable safe map', async t => {
  const f = copyFixture(t);
  const dry = await copier.copyBlobs({ ...f.options, store: undefined, fetchImpl: () => assert.fail('Dry-run fetches no bytes') });
  assert.equal(dry.mode, 'dry-run');
  assert.equal(dry.verified, 0);
  assert.deepEqual(f.uploads, []);
  let rows = JSON.parse(fs.readFileSync(f.options.mapPath));
  assert.equal(rows[0].status, 'planned');
  assert.ok(!rows[0].sha256);
  const applied = await copier.copyBlobs({ ...f.options, apply: true });
  assert.equal(applied.verified, 1);
  assert.deepEqual(f.uploads, ['public/folder/image.png']);
  assert.deepEqual(f.objects.get('public/folder/image.png').bytes, f.bytes);
  const content = fs.readFileSync(f.options.mapPath, 'utf8');
  assert.ok(!content.includes('PRIVATE_SIGNATURE'));
  rows = JSON.parse(content);
  assert.match(rows[0].sha256, /^[a-f0-9]{64}$/);
  assert.equal(rows[0].targetUrl, 'https://preview.fixture.test/api/blob-read?key=public%2Ffolder%2Fimage.png');
  await copier.copyBlobs({ ...f.options, apply: true });
  assert.equal(f.uploads.length, 1, 'Resume verifies an existing object before skipping');
  await copier.copyBlobs(f.options);
  assert.equal(JSON.parse(fs.readFileSync(f.options.mapPath))[0].status, 'verified');
});

test('copy template rejects private, oversized, hostile URL, checkpoint and target collision cases', async t => {
  for (const patch of [{ access: 'private' }, { size: 6 * 1024 * 1024 + 1 },
    { url: 'https://evil.test/object' }, { url: 'https://fixture.public.blob.vercel-storage.com/file?token=PRIVATE' }]) {
    const f = copyFixture(t);
    await assert.rejects(copier.copyBlobs({ ...f.options, apply: true, list: async () => ({ blobs: [{ ...f.blob, ...patch }] }) }));
    assert.deepEqual(f.uploads, []);
    assert.ok(!fs.existsSync(f.options.mapPath));
  }
  const f = copyFixture(t);
  f.objects.set('public/folder/image.png', { bytes: new Uint8Array([1]), contentType: 'image/png' });
  await assert.rejects(copier.copyBlobs({ ...f.options, apply: true }), /Conflicting target/);
  assert.deepEqual(f.uploads, []);
  fs.writeFileSync(f.options.mapPath, JSON.stringify([{ sourceUrl: f.blob.url, secret: 'PRIVATE' }]));
  await assert.rejects(copier.copyBlobs(f.options), /Invalid URL map/);
});

test('copy template handles pagination and stops repeated cursors or corrupt verification', async t => {
  const f = copyFixture(t), cursors = [];
  const result = await copier.copyBlobs({ ...f.options, list: async ({ cursor }) => {
    cursors.push(cursor);
    return cursor ? { blobs: [f.blob], hasMore: false } : { blobs: [], hasMore: true, cursor: 'page2' };
  } });
  assert.equal(result.processed, 1);
  assert.deepEqual(cursors, [undefined, 'page2']);
  await assert.rejects(copier.copyBlobs({ ...f.options,
    list: async () => ({ blobs: [], hasMore: true, cursor: 'same' }) }), /pagination did not advance/);
  const broken = copyFixture(t);
  broken.options.store.get = async () => new Uint8Array([1]).buffer;
  await assert.rejects(copier.copyBlobs({ ...broken.options, apply: true }), /verification failed/);
  assert.ok(!fs.existsSync(broken.options.mapPath), 'Unverified objects never become map checkpoints');
});

test('unified migration capability ships both flows and passes graph/size contracts', () => {
  assert.ok(read('SKILL.md').split('\n').length <= 200);
  for (const check of [findBrokenLinks, findDeepReferenceLinks, findMissingTocs, findOversizedFiles]) assert.deepEqual(check(capability).filter(item => item.file.startsWith('makers-migration')), []);
  const meta = JSON.parse(fs.readFileSync(path.join(repo, '_meta.json'), 'utf8'));
  const listed = meta.files.filter(f => f.includes('/makers-migration-') || f.endsWith('/makers-migration.md'));
  assert.equal(listed.length, 14);
  assert.ok(!meta.files.some(f => f.includes('/makers-vercel-migration/')));
  for (const flow of ['agent-migration.md', 'vercel-migration.md']) {
    assert.ok(read('SKILL.md').includes(`](makers-migration-${flow})`), `${flow} is reachable from the entry`);
  }
  assert.ok(!meta.files.some(f => f.startsWith('fixtures/')));
  for (const f of listed) assert.ok(fs.existsSync(path.join(repo, f)));
});

test('installed CLI schema accepts the published config example when explicitly provided', t => {
  // Optional external contract check, independent of test installation paths.
  if (!process.env.MAKERS_CONFIG_SCHEMA) { t.skip('Set MAKERS_CONFIG_SCHEMA to a released CLI config-schema.js'); return; }
  const text = read('references/vercel-config-mapping.md');
  const example = JSON.parse(text.match(/```json\n([\s\S]*?)```/)[1]);
  const script = `const fs=require('node:fs');const {tefConfigSchema}=require(process.argv[1]);
    const result=tefConfigSchema.safeParse(JSON.parse(fs.readFileSync(0,'utf8')));
    if(!result.success){console.error('Published example rejected by CLI schema');process.exit(1);}`;
  const result = spawnSync(process.execPath, ['-e', script, process.env.MAKERS_CONFIG_SCHEMA], { input: JSON.stringify(example), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('generated platform entries route both migration flows with resolvable links', () => {
  for (const target of ['codex/makers-migration.md', 'cursor/rules/makers-migration.mdc']) {
    const full = path.join(repo, target), text = fs.readFileSync(full, 'utf8');
    for (const [, link] of text.matchAll(/\]\(([^)]+\.md)(?:#[^)]*)?\)/g)) {
      assert.ok(fs.existsSync(path.resolve(path.dirname(full), link)), `${target}: ${link}`);
    }
    assert.match(text, /name: edgeone-makers-migration/);
    assert.match(text, /references\/makers-migration-vercel-migration\.md/);
    assert.match(text, /references\/makers-migration-agent-migration\.md/);
  }
});


test('only one migration capability remains in discovery and generated packages', () => {
  for (const entry of ['AGENTS.md', 'CLAUDE.md', 'SKILL.md', 'skills/edgeone-makers-tools/SKILL.md']) {
    const text = fs.readFileSync(path.join(repo, entry), 'utf8');
    assert.equal(text.split('\n').filter(line => line.startsWith('| Migrate')).length, 1, entry);
    assert.ok(text.includes('makers-migration.md'));
    assert.ok(!text.includes('makers-vercel-migration'));
  }
  for (const removed of ['codex/makers-vercel-migration.md', 'cursor/rules/makers-vercel-migration.mdc',
    'skills/edgeone-makers-tools/references/makers-vercel-migration']) {
    assert.ok(!fs.existsSync(path.join(repo, removed)), `${removed} must not remain discoverable`);
  }
});
