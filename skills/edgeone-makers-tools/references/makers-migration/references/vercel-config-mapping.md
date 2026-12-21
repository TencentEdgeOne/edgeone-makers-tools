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

For Next.js, retain routing callbacks by default: the OpenNext adapter reads the
built `routes-manifest.json` and emits redirects, headers and phased rewrites into
the server handler's `config.json`. Inspect the adapter version actually invoked,
conversion warnings and generated routes before deciding whether a fallback is needed.
Do not duplicate the same rules in `edgeone.json` or remove callbacks automatically.
Use platform rules only for an explicitly selected, behaviorally verified fallback;
account for precedence and remove competing definitions only within that approved plan.
Dynamic/env-dependent callbacks need the correct build environment and output review.
Also review `next.config.headers`, `basePath`, locale/domain redirects and proxies.
A matching config shape does not prove query preservation: compare redirect status,
path and complete query against Vercel. Treat required mismatches as blockers.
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
it is redacted. Never `cat`/print the result, interpolate secret values into recorded CLI
arguments, log child-process stdout/stderr, or parse dotenv by splitting on `=`.
Quoted multiline values, escaped newlines and empty intentional values matter.

After the user confirms the migration plan, acquire the selected source values
through an authenticated connector or an authorized private local env file. Use a
proper dotenv parser. Configure available values automatically through the supported
Makers per-key command rather than defaulting every business variable to manual setup.
Check `vercel env pull --help` and `edgeone makers env set --help` on the actual
installed CLIs; require the target-environment option before non-interactive writes.

```bash
# Illustrative non-secret value; use the environment selected in the confirmed plan.
PAGES_SOURCE=skills edgeone makers env set APP_ENV preview -e preview
```

Select one source environment with Vercel's `--environment` and explicitly select
Makers `-e preview` or `-e production` for every write. Do not infer equivalent scopes
or overwrite existing target values without accounting for them in the plan. The CLI
supports per-key setting, not a documented bulk import, `--stdin` or `--from-file`.
`--platform` belongs to deploy commands, not env commands.

For secrets, use a protected connector or a private host process that reads the
approved local file and invokes the CLI without putting values in recorded tool
arguments or printing child output. The CLI's positional VALUE can be visible to
local process inspection; if the host/task does not permit that transport, use a
protected API or leave the key pending user provisioning. Never fabricate missing
values. Record only names, target environment and success/failure status.

Remote `env set` configuration, local `.env` build loading and AI Gateway provisioning
are distinct. `.env.example` lists required names; it does not supply business secrets.
AI Gateway declarations can enable platform credential provisioning for explicitly
selected Agent migrations, unless `--skip-ai-gateway-sync` is set. Do not enable it
for ordinary Vercel apps as a substitute for migrating their business variables.

Verify the selected remote scope through safe metadata and observable runtime behavior;
`env ls` may expose values, so do not forward its raw output. Confirm server-only
values stay out of responses and client assets. Rebuild after changing public/build-time
variables and retest the deployed preview; local loading alone is not remote acceptance.
Block dependent tests for missing keys. Clean authorized temporary secret files in a
`finally` block and never commit `.env*` containing values.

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
