# Read-only inventory

## Contents

- [Evidence and coverage](#evidence-and-coverage)
- [Signal table](#signal-table)
- [Scanner](#scanner)
- [Classify and close gaps](#classify-and-close-gaps)

## Evidence and coverage

Start at the application root, not an arbitrary monorepo root. Locate workspace
packages and shared configs without executing them. Record paths and line numbers,
dependency names and env names only; never echo source lines, config values, `.env`
contents, `.vercel/project.json` IDs or token-bearing URLs. Read repository status
before edits so unrelated changes remain intact.

The scanner below uses Node built-ins, reads files without writes or network calls,
does not import project config and prints metadata only. Run via `node --input-type=module`
with the fenced module as stdin and the project root as its first argument, or execute
it from a host's read-only JS runner. Do not save it into the project during P0.
Use its `scanProject(root)` export for an in-process host. No dependencies to install.

## Signal table

| Evidence | Inspect / classify |
|---|---|
| `vercel.json`, `vercel.ts`, `.vercel/` | Every config field, dynamic config, dashboard project settings |
| package/workspace configs and lockfiles | Framework, adapter, `@vercel/*`, Vercel build/dev commands |
| `api/` JS/TS/Go/Python | Runtime, entry shape, imports, routes, local assets and background work |
| Next `app/api`, `pages/api`, middleware | Framework-native routes; retain unless Vercel-specific behavior is found |
| Astro/Svelte/Nuxt/Vite config | Active adapter or preset, server/static mode, output, conditional config |
| Env names and references | User variables, `VERCEL_*`, public prefixes, dynamically indexed env access |
| Blob server/client imports and public Blob hosts | Private access, direct uploads, URLs persisted in data, size/metadata |
| Cron, `has`/`missing`, raw `routes` | Non-equivalent configuration; no unconditional fallback |
| Analytics, Speed Insights, `@vercel/functions` | Keep/remove decision; inspect helpers including `waitUntil` |
| KV/Postgres/Edge Config | Retain service dependency, defer data/service conversion |
| `revalidate`, ISR, edge pages, edge middleware | Migration needs manual compatibility review, not blanket unsupported-platform claims |
| Unknown Vercel imports/strings/config fields | Explicit review finding; never silently ignore |

## Scanner

```javascript
// vercel-inventory:start
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function scanProject(root) {
  root = path.resolve(root);
  if (!fs.statSync(root).isDirectory()) throw new Error('Application root must be a directory');
  const findings = [], gaps = [], packages = [], envNames = new Set();
  const excluded = new Set(['.git', 'node_modules', '.next', '.nuxt', '.output',
    '.svelte-kit', '.edgeone', 'dist', 'build', '.turbo', '.venv', 'venv', '__pycache__']);
  let filesRead = 0, excludedDirectories = 0;
  const posix = p => p.split(path.sep).join('/');
  const add = (kind, file, line = 1) => findings.push({ kind, file: posix(file), line });
  function readEnvNames(text, file) {
    let quote = null;
    for (const line of text.split(/\r?\n/)) {
      let value = line;
      if (!quote) {
        const assignment = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!assignment) continue;
        envNames.add(assignment[1]);
        value = assignment[2];
        if (!['"', "'", '`'].includes(value[0])) continue;
        quote = value[0]; value = value.slice(1);
      }
      for (let i = 0; i < value.length; i++) {
        if (value[i] === '\\') { i++; continue; }
        if (value[i] === quote) { quote = null; break; }
      }
    }
    if (quote) gaps.push({ file: posix(file), reason: 'unterminated-env-quote' });
  }
  const signals = [
    ['vercel-reference', /\bvercel\b|\.vercel\//i],
    ['vercel-adapter', /@astrojs\/vercel|@sveltejs\/adapter-vercel|vercel[_-]edge|preset\s*:\s*['"]vercel/],
    ['blob', /@vercel\/blob|\.public\.blob\.vercel-storage\.com/],
    ['blob-client', /@vercel\/blob\/client|\bhandleUpload\s*\(/],
    ['blob-private', /access\s*:\s*['"]private['"]/],
    ['analytics', /@vercel\/analytics/],
    ['speed-insights', /@vercel\/speed-insights/],
    ['platform-helpers', /@vercel\/functions|\bwaitUntil\s*\(/],
    ['deferred-service', /@vercel\/(?:kv|postgres|edge-config)|@upstash\/(?:redis|vercel)/],
    ['edge-runtime', /runtime\s*[:=]\s*['"]edge['"]|@vercel\/edge/],
    ['isr-review', /\brevalidate\b|\bisr\s*:/],
    ['next-routing-review', /\b(?:redirects|rewrites)\s*(?:\(|:)/],
    ['dynamic-env-review', /(?:process\.env|import\.meta\.env|os\.environ|Deno\.env)\s*\[/],
  ];
  function walk(dir, rel = '') {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch { gaps.push({ file: posix(rel || '.'), reason: 'unreadable-directory' }); return; }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(rel, entry.name), full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) { gaps.push({ file: posix(file), reason: 'symlink-not-followed' }); continue; }
      if (entry.isDirectory()) {
        if (entry.name === '.vercel') { add('vercel-link-or-output', file); continue; }
        if (excluded.has(entry.name)) { excludedDirectories++; continue; }
        walk(full, file); continue;
      }
      if (!entry.isFile()) continue;
      if (/^\.env(?:\.|$)/.test(entry.name)) {
        try {
          if (fs.statSync(full).size > 2 * 1024 * 1024) { gaps.push({ file: posix(file), reason: 'over-2MiB-env' }); continue; }
          // Extract only names; values never leave this local scope.
          const text = fs.readFileSync(full, 'utf8');
          readEnvNames(text, file);
          add('env-file-names-only', file);
        } catch { gaps.push({ file: posix(file), reason: 'unreadable-env' }); }
        continue;
      }
      const standaloneApi = posix(file).startsWith('api/');
      const supportedApi = /\.(?:[cm]?[jt]s|go|py)$/.test(file);
      if (standaloneApi && !supportedApi) add('api-asset-or-unsupported-runtime', file);
      if (!/\.(?:[cm]?[jt]sx?|json|jsonc|ya?ml|toml|py|go|astro|svelte|vue|html|txt|lock)$/.test(file)
          && !/^(?:\.nvmrc|\.node-version|Dockerfile|Procfile)$/.test(entry.name)) {
        if (standaloneApi) gaps.push({ file: posix(file), reason: 'unscanned-api-file' });
        continue;
      }
      let text;
      try {
        if (fs.statSync(full).size > 2 * 1024 * 1024) { gaps.push({ file: posix(file), reason: 'over-2MiB' }); continue; }
        text = fs.readFileSync(full, 'utf8'); filesRead++;
      } catch { gaps.push({ file: posix(file), reason: 'unreadable-file' }); continue; }
      if (text.includes('\0')) { gaps.push({ file: posix(file), reason: 'binary' }); continue; }
      if (entry.name === 'vercel.ts') add('dynamic-vercel-config', file);
      if (/^middleware\.[cm]?[jt]s$/.test(entry.name)) add('middleware-review', file);
      if (/^(?:app|src\/app|pages|src\/pages|server)\/api\//.test(posix(file))) add('framework-native-api', file);
      if (standaloneApi && supportedApi) {
        const kind = /\.go$/.test(file) ? 'go' : /\.py$/.test(file) ? 'python'
          : /\bVercelRequest\b|\bVercelResponse\b/.test(text) ? 'vercel-node'
          : /\bexpress\b/.test(text) ? 'express' : 'web-or-node-review';
        add(`standalone-api:${kind}`, file);
      }
      if (/^(?:next|astro|svelte|nuxt|vite)\.config\./.test(entry.name)) add('framework-config', file);
      if (entry.name === 'package.json' || entry.name === 'vercel.json') {
        try {
          const json = JSON.parse(text);
          if (entry.name === 'package.json') {
            const names = Object.keys({ ...json.dependencies, ...json.devDependencies, ...json.optionalDependencies });
            const framework = [['nextjs', 'next'], ['astro', 'astro'], ['sveltekit', '@sveltejs/kit'],
              ['nuxt', 'nuxt'], ['vite-spa', 'vite']].find(([, dep]) => names.includes(dep))?.[0] || 'static-or-other';
            packages.push({ file: posix(file), framework, vercelDependencies: names.filter(n => n.startsWith('@vercel/')) });
            if (json.workspaces) add('workspace-review', file);
          } else {
            add('vercel-config', file);
            for (const names of [json.env, json.build?.env]) {
              if (names && typeof names === 'object') for (const name of Object.keys(names)) envNames.add(name);
            }
            function fields(value, key = '') {
              if (!value || typeof value !== 'object') return;
              for (const [name, child] of Object.entries(value)) {
                const field = `${key}${Array.isArray(value) ? '[]' : name}`;
                add(`config-field:${field}`, file);
                fields(child, `${field}.`);
              }
            }
            fields(json);
          }
        } catch { add('unparsed-config-review', file); }
      }
      const lines = text.split(/\r?\n/);
      lines.forEach((line, index) => {
        for (const [kind, regex] of signals) if (regex.test(line)) add(kind, file, index + 1);
        for (const m of line.matchAll(/\b(?:NEXT_PUBLIC_|NUXT_PUBLIC_)?VERCEL_[A-Z0-9_]+\b/g)) {
          envNames.add(m[0]); add('vercel-system-env', file, index + 1);
        }
        for (const m of line.matchAll(/(?:process\.env|import\.meta\.env)\.([A-Z_][A-Z0-9_]*)/g)) envNames.add(m[1]);
        for (const m of line.matchAll(/(?:process\.env|os\.environ|import\.meta\.env)\[['"]([A-Z_][A-Z0-9_]*)['"]\]|(?:os\.getenv|Deno\.env\.get)\(['"]([A-Z_][A-Z0-9_]*)['"]/g)) envNames.add(m[1] || m[2]);
      });
    }
  }
  walk(root);
  return { packages, envNames: [...envNames].sort(),
    findings: [...new Map(findings.map(f => [JSON.stringify(f), f])).values()],
    coverage: { filesRead, excludedDirectories, gaps, dashboardSettings: 'not inspected' } };
}
if (import.meta.url.startsWith('file:') && process.argv[1]
    && (process.argv[1] === '-' || import.meta.url === pathToFileURL(process.argv[1]).href)) {
  try { console.log(JSON.stringify(scanProject(process.argv[2] || '.'), null, 2)); }
  catch { console.error('Inventory failed; verify root/access without printing source or credentials.'); process.exitCode = 1; }
}
// vercel-inventory:end
```

## Classify and close gaps

For each package select the framework, active config, server/static mode and root.
Confirm build/install/output settings and Node version from Vercel's dashboard if
they are not declared locally. Dashboard settings, environment scopes, configured
domains and Blob access/size are not derivable from source alone. Record them as
pending metadata; do not access private credential caches to discover them.

Review unknown config fields and broad `vercel-reference` findings, including
re-exports, custom wrappers, string-built imports, legacy `builds`/`routes`, nested
config and conditional presets. Search shared modules referenced outside the root
only within authorized repository scope. Treat coverage gaps as unfinished inventory.
Tests/lockfiles can contain historical matches: distinguish inactive references
from live dependencies in the plan; do not mechanically rewrite every occurrence.
