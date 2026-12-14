# Configuration and environment mapping

## Contents

- [Build and function settings](#build-and-function-settings)
- [Routing semantics](#routing-semantics)
- [Regions and Node](#regions-and-node)
- [Environment transfer](#environment-transfer)
- [System variables](#system-variables)
- [Unsupported configuration](#unsupported-configuration)

## Build and function settings

Merge with the existing `edgeone.json`; omit fields already provided correctly by
framework defaults. Do not dump the source config or evaluate `vercel.ts` or
`next.config` to extract it during inventory. Inspect configuration as source.

| Vercel | Makers | Constraint |
|---|---|---|
| `buildCommand` | `buildCommand` | Replace `vercel build` with the framework build script; inspect existing scripts first |
| `installCommand` | `installCommand` | Preserve package manager and lockfile; no unrelated upgrades |
| `outputDirectory` | `outputDirectory` | Replace `.vercel/output` and foreign adapter output with the framework target |
| `devCommand` | Existing framework `dev` script / CLI-documented `devCommand` | Verify current CLI support; no guessed schema fields |
| `framework` | Framework auto-detection | Do not copy Vercel's framework identifier into an `agents.framework` setting |
| `functions.<glob>.maxDuration` / exported duration | `cloudFunctions.maxDuration` | One project-wide value, 10–120 seconds; preserve intent through a plan decision |
| `functions.<glob>.includeFiles` | `cloudFunctions.includeFiles` | Array of project-root-relative globs; validate included assets after moving functions |
| `regions` | `cloudFunctions.regions.mainland/overseas` | Geographic mapping with target-site availability checks |
| dashboard Node version / `engines.node` | `nodeVersion` + compatible `engines.node` | Build Node and Cloud Function runtime are separate |

Current configuration uses top-level `cloudFunctions.maxDuration`, `includeFiles`
and `regions`; nested `cloudFunctions.nodejs/python/go` and legacy `node-functions`
are compatibility fields, not the generated format. Vercel per-function values
cannot be represented exactly: if values differ, present the project-wide choice
in P1. A duration outside 10–120 is a blocker until behavior is redesigned/approved;
do not clamp silently. Do not convert Edge Runtime timeouts into Cloud Function settings.
Union include globs only after confirming they contain application assets, never
`.env*`, auth caches or credential files. Fix paths in `fs` calls and relative imports.
Do not claim per-function scoping survives a project-wide union.

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "cloudFunctions": {
    "maxDuration": 60,
    "includeFiles": ["assets/locales/**"],
    "regions": { "overseas": ["ap-tokyo"] }
  },
  "redirects": [{ "source": "/old/:id", "destination": "/new/:id", "statusCode": 308 }],
  "rewrites": [{ "source": "/proxy/:path*", "destination": "/api/:path*" }],
  "headers": [{ "source": "/assets/*", "headers": [{ "key": "Cache-Control", "value": "public, max-age=3600" }] }]
}
```

## Routing semantics

Translate `redirects`, `rewrites`, `headers` preserving array order, capture names,
query strings and status. `permanent: true/false` defaults to 308/307; an explicit
statusCode takes precedence. Do not convert a method-preserving 307/308 to 301/302.
Makers source/destination patterns permit named parameters and one wildcard;
regex groups, multiple wildcards and advanced path-to-regexp syntax need review.

| Source syntax | Migration |
|---|---|
| `/posts/:id` | Keep named parameter and test a concrete URL |
| `/docs/:path*` | Keep one named catch-all; preserve destination capture |
| `/(.*)` and destination `/$1` | Translate together to `/:path*` and `/:path*` only when equivalent |
| `/x/:id(\\d+)`, optional `:id?`, multiple stars | No automatic equivalent; report and block when required |
| `has` / `missing` | Report entire rule; never drop conditions and apply it to all requests |
| `rewrites.beforeFiles/afterFiles/fallback` from Next | Preserve phase semantics or mark non-equivalent; do not flatten blindly |
| Legacy `routes` with `handle`, `continue`, `check`, regex | Inventory every entry; no bulk copy to `rewrites` |

Next routing callbacks are not run by Makers. Migrate literal supported arrays,
then remove only the represented callbacks. Dynamic computation/env-based arrays
require source review and explicit values; retain unresolved behavior as a blocker.
Also review `next.config.headers`, `basePath`, locale/domain redirects and proxies.
Built-in Next middleware stays framework-native. Custom header values must satisfy
target schema, including valid header names and `Cache-Control` directives.
Preserve CORS, security headers and cache policy. Do not use a SPA rewrite to swallow
`/api/*`, Blob reads or real static assets. Verify redirects without automatic follow.

## Regions and Node

Representative geographic candidates are `hnd1` → `ap-tokyo`, `sin1` → `ap-singapore`,
`fra1` → `eu-frankfurt`, `iad1` → `na-ashburn`, `sfo1` → `na-siliconvalley`.
These are locality suggestions, not availability promises or workspace choices.
Verify supported regions for the confirmed site/project; never invent a fallback
for unknown Vercel regions. Mainland regions are explicitly selected, not implied
by a user's language. Region affects functions, not CDN coverage or data residency guarantees.

Check dashboard Node setting, `engines.node`, `.nvmrc`, `.node-version` and native
dependencies for agreement. Resolve ranges against the builder's available majors;
do not silently downgrade or install a different framework to satisfy a range.
`nodeVersion` chooses build Node; it does not change the separately provided runtime.
Verify runtime-dependent APIs against the current function/framework reference.

## Environment transfer

The MVP migrates one selected source environment, not automatic production/preview
scope mapping. List names and required public/server usage; source/dashboard scopes
and inaccessible encrypted values stay pending. Confirm the target project/workspace
using the CLI workflow before any remote writes or local overwrite. Reuse an
existing valid Vercel association; never link to a guessed team just to pull env.

Vercel `env pull` writes plaintext to a file by design. That is **not** compatible
with a task forbidding any new plaintext secret files. Prefer an authenticated
connector/API that reads values into memory and writes each key through a protected
tool channel. If only CLIs are available, use an approved host's private temporary
file/secure storage flow with explicit user authorization for that temporary secret
file, or let the user provision values manually. Do not call `env pull` and pretend
it is redacted. Never `cat`/print the result, interpolate secret values into CLI
arguments, log child-process stdout/stderr, or parse dotenv by splitting on `=`.
Quoted multiline values, escaped newlines and empty intentional values matter.

Check `vercel env pull --help` and `edgeone makers env set --help` on the actual
installed CLIs. The source CLI supports `--environment`; choose one intentionally.
The Makers CLI supports per-key env setting; do not invent `--stdin`, `--from-file`
or a bulk import. Its positional VALUE is unsuitable for secrets in recorded tool
calls: use a protected connector or user-entered prompt whose echo is known safe.
Verify by names/status, never by `env ls` output if it exposes values. Record keys
that could not be transferred and block dependent tests until provisioned. Clean
authorized temporary secret files in a `finally` block; never commit `.env*`.

## System variables

| Vercel reference | Explicit replacement / decision |
|---|---|
| `VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL` | Server `APP_ORIGIN`, a full URL; inspect existing code that prepends `https://` |
| `NEXT_PUBLIC_VERCEL_URL`, `NUXT_PUBLIC_VERCEL_URL` | Deliberately public `NEXT_PUBLIC_APP_ORIGIN` / Nuxt runtimeConfig; no secrets |
| `VERCEL_ENV`, `VERCEL_TARGET_ENV` | `APP_ENV` with intentionally selected meaning; it is not automatically `NODE_ENV` |
| `VERCEL_REGION` | Use context server metadata where documented, or an explicit deployment variable |
| `VERCEL_GIT_*` | Explicit CI/build metadata, only if the application needs it |
| `VERCEL`, `VERCEL_OIDC_TOKEN` | Review platform branch / identity requirement; no fabricated Makers equivalent |

Replace name and semantics together. Keep client/server boundaries and configure
OAuth callback allowlists manually with the user. Once the preview URL is known,
set its explicit origin securely and rebuild/redeploy if it is compiled into assets.
Unrecognized system variables remain review findings; no blanket text replacement.

## Unsupported configuration

Report `crons`, `cleanUrls`, `trailingSlash`, `images`, `bulkRedirectsPath`, conditional
rules, dynamic `vercel.ts`, legacy `builds`/community runtimes and every unknown
field. They are outside automatic MVP migration even if Makers supports a related
feature. Do not copy Vercel `$schema`, IDs, `env`/`build.env` literals or secret headers
into generated config. Report field names only. Preserve required behavior through
an explicitly approved follow-up or mark preview deployment blocked.
