# NestJS

## Contents

- [What NestJS is on this platform](#what-nestjs-is-on-this-platform)
- [Prerequisites](#prerequisites)
- [CLI version floor](#cli-version-floor)
- [Project layout](#project-layout)
- [The entry file](#the-entry-file)
- [Route prefixes](#route-prefixes)
- [Migrating an existing app](#migrating-an-existing-app)
- [Decorators and metadata](#decorators-and-metadata)
- [Dependencies](#dependencies)
- [Local development and deployment](#local-development-and-deployment)
- [Runtime limits](#runtime-limits)
- [Troubleshooting](#troubleshooting)

## What NestJS is on this platform

Makers supports NestJS through an **Express-compatible handler**: you export the
Nest application instance, and Makers provides the HTTP server. Controllers,
modules, providers, pipes, guards, interceptors and exception filters all stay
exactly as they are.

Concretely, NestJS runs as a **Node Cloud Function**, not as a frontend framework
with a platform adapter. The CLI compiles the entry and its imports into one HTTP
server at `.edgeone/cloud-functions/api-node/index.mjs` and wraps the Nest app
as an Express-style handler, created lazily once per instance and reused for
every request — otherwise each request would rebuild the DI container.

So the seven slots in the framework overview do not apply: no `@edgeone/*`
adapter, no `buildCommand` or `outputDirectory` to declare in `edgeone.json`, no
preview asset-prefix option, and no framework-specific 404 file. Unmatched
routes get a 404 JSON response from the generated server. A full-stack framework
that forgets its adapter previews fine and deploys broken; a Nest project has no
adapter to forget, but it does have an entry-file contract the builder must
recognise.

Read the `makers-cloud-functions` skill for general Cloud Function rules (file
names, `context.env`, routes). This document covers what Nest adds.

## Prerequisites

| Item | Requirement |
|------|-------------|
| HTTP adapter | `@nestjs/platform-express` only — Fastify is not supported |
| `typescript` | installed in the project (a dev dependency is fine) |
| Root config | `tsconfig.json` at the project root |
| Cloud Function runtime | Node 20 |
| CLI | `edgeone@1.7.8-beta.2` or later (verified with `1.7.8-beta.3`) |

The two decorator switches must be on in `tsconfig.json`. The Makers build falls
back and enables them automatically, but your local `tsc` / `nest build` needs
them declared:

```json
{
  "compilerOptions": {
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true
  }
}
```

## CLI version floor

The platform guide names `edgeone@1.7.8-beta.2` as the CLI package version; the
Nest implementation was verified against `edgeone@1.7.8-beta.3` on CLI branch
`feature/1123`. The two have **identical Nest build behaviour** — beta.3 only
removes the production-deploy precheck, so `-e preview` can be the first
deployment.

The pieces landed in stages: entry detection, decorator metadata and the lazy
wrapper in `1.7.6`; automatic `externalNodeModules` collection, peer dependency
copying and the non-fatal tsconfig-flag warning in `1.7.8-beta.1`. Use beta.2 or
the first published build containing those commits. Earlier `1.7.6` builds need
hand-written `externalNodeModules`, miss `rxjs` peers, and fail when the tsconfig
decorator flags are absent. A beta tag is not a public release guarantee — check
the installed version and the capabilities its `edgeone makers deploy --help`
exposes.

## Project layout

The entry lives under `cloud-functions/` (the legacy `node-functions/` name is
used only when `cloud-functions/` is empty) and its filename **must** use double
square brackets to capture multi-level paths:

```
cloud-functions/[[path]].ts       →  takes over every path
cloud-functions/api/[[path]].ts   →  takes over everything under /api
```

A typical project keeps the existing business code untouched:

```
my-nest-api/
├── cloud-functions/
│   └── api/
│       └── [[path]].ts     # the only entry, consumes the /api prefix
├── server/                 # existing Nest modules, controllers, services
├── client/                 # optional frontend
├── edgeone.json
├── tsconfig.json
└── package.json
```

- Files named `index.ts`, `main.ts` or any plain name are skipped by the
  function scanner with a warning. A copied `main.ts` is the most common reason
  an API silently returns 404.
- The entry can import `.ts` source files directly. There is no `tsc` or
  `nest build` step before the Makers build.
- A root `tsconfig.json` and a `typescript` resolvable from the project are hard
  requirements. Both are read for the decorator transform below.

## The entry file

```typescript
// cloud-functions/[[path]].ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

const app = await NestFactory.create(AppModule);

app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

export default app;
```

Three hard constraints:

1. **Do not write `app.listen()`.** The port belongs to Makers. The CLI strips a
   literal `app.listen(...)`, including the `await` form, and calls `app.init()`
   instead — but the strip matches the name `app` only. A leftover
   `server.listen(3000)` really listens inside the request handler and the
   second request in the same instance fails with `EADDRINUSE`.
2. **Name the instance `app`.** The platform contract depends on it, and the
   CLI's `listen` stripping matches that literal name.
3. **Use `export default app`.** Not a named export, not `module.exports`. The
   generated wrapper reads the ESM default export; without an exported
   identifier the file is treated as an ordinary Cloud Function and every route
   silently 404s.

Global pipes, filters, guards and other configuration go **before**
`export default` and take effect normally. Other parts of the contract:

- `reflect-metadata` is imported by your code. The CLI does not inject it, and
  constructor injection depends on the metadata it provides.
- `NestFactory` is a **named import** from `@nestjs/core`. The detector records
  local names from named/default imports only; `import * as Nest from
  '@nestjs/core'` does not register one.
- Top-level await is expected: the builder parses it, targets Node 18 for the
  inner esbuild transform, and places the code inside an async wrapper. The
  platform runtime remains Node 20.
- Do not write `export default await NestFactory.create(AppModule)` — there is
  then no exported identifier for the detector to bind.
- Detection runs first on the entry's AST, then on esbuild's import graph as a
  fallback. Nest is checked **before** Express, Koa and Hono in the graph pass,
  because `@nestjs/platform-express` usually brings `express` into the same
  project — matching Express first produces `await app(req, res)` and an
  `app is not a function` error at runtime.

A complete entry can keep decorators inline and import business code from
elsewhere in the project:

```typescript
// cloud-functions/api/[[path]].ts
import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TodosController, TodosService } from '../../server/modules/todos.js';

@Controller('health')
class HealthController {
  @Get()
  health() {
    return { ok: true };
  }
}

@Module({
  controllers: [HealthController, TodosController],
  providers: [TodosService],
})
class AppModule {}

const app = await NestFactory.create(AppModule);

export default app;
```

## Route prefixes

The entry file's directory is consumed by Makers and is **not** passed on to
Nest:

| Entry | External request | Controller receives |
|-------|------------------|---------------------|
| `cloud-functions/[[path]].ts` | `/todos` | `/todos` |
| `cloud-functions/api/[[path]].ts` | `/api/todos` | `/todos` |

So `@Controller('todos')` stays as it is: do not add an `api` prefix to the
decorator and do not call `setGlobalPrefix('api')`. If the old `main.ts` stripped
the prefix by hand (for example `request.url.slice(4)`), delete that logic when
migrating or the prefix gets stripped twice.

## Migrating an existing app

| In the old `main.ts` | What to do |
|----------------------|------------|
| `app.listen(port)` | delete — Makers owns the port |
| `app.useStaticAssets()` | delete — static assets are served by Makers |
| Manual `/api` prefix stripping | delete — see route prefixes above |
| `app.enableShutdownHooks()` | delete — no persistent process to shut down |
| `useGlobalPipes` and other global configuration | keep, place before `export default` |
| Controllers, modules, providers | leave unchanged |

The original `main.ts` does not take part in the Makers build. It can stay in the
repository for local debugging.

## Decorators and metadata

Nest's constructor injection and DTO validation need `design:paramtypes` and
`design:type`, which only TypeScript's `emitDecoratorMetadata` emits. esbuild
does not implement it. The CLI therefore transforms each `.ts` source with the
project's own TypeScript before handing it to esbuild, using a single-file
transform — the same idea as `nest build --builder swc`.

Declare the two flags yourself so your own `tsc --noEmit` agrees with the build:

```json
{
  "compilerOptions": {
    "target": "ES2021",
    "module": "ESNext",
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "esModuleInterop": true,
    "useDefineForClassFields": false,
    "strict": true
  }
}
```

The builder forces `experimentalDecorators` and `emitDecoratorMetadata` on
(missing or `false` now only warns), and overrides `module: ESNext` — CommonJS
would turn `export default app` into `exports.default`, which the wrapper
cannot find. It also pins `target: ES2021` with
`useDefineForClassFields: false` (ES2022 define semantics erase uninitialised
fields used by TypeORM and class-validator), `esModuleInterop: true`,
`importHelpers: false`, and disables declaration/composite/incremental/source
map output for this transform. Your remaining options, including `strict` and
path aliases, are preserved.

This is **not** a type check: the transform does not resolve types across files.
Run `tsc --noEmit` (or `nest build`) yourself. A missing `typescript` package
or an unreadable root `tsconfig.json` is a hard build error, not a warning.

Several caches are keyed by project root or file mtime, so restart a long-lived
`makers dev` after changing tsconfig options or dependency versions.

## Dependencies

Declare what you actually import, with versions, in `package.json`:
`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`,
`reflect-metadata`, `rxjs`, plus any DTO/validation packages, and `typescript`
as a development dependency. `rxjs` is a peer of `@nestjs/core`; the CLI copies
installed peers into the bundle, but a peer that is not installed cannot be
copied and surfaces as a runtime `ERR_MODULE_NOT_FOUND`.

**Do not hand-write `cloudFunctions.externalNodeModules` for ordinary Nest
imports.** The Nest build marks packages external, reads esbuild's metafile, and
collects the bare packages your code actually imports — then unions that with
any list you did declare. Unused Nest optional packages are therefore not
reported as missing. Two exceptions:

- Dynamic `require(variable)` and native modules loaded only at runtime never
  appear in the metafile. Declare those explicitly.
- Versions come from your `package.json` (dependencies, then devDependencies,
  then peerDependencies), then the installed package version, then `latest`
  with a warning. Declaring versions keeps builds reproducible.

Nest builds also strip `*.map`, `*.ts` (keeping `*.d.ts`), `*.md`, `LICENSE`
and test/example directories from the bundled `node_modules`. A dependency
that reads its own files at runtime is the one case worth checking.

## Local development and deployment

`edgeone makers dev` serves the API and the frontend together on
`http://localhost:8088`. `edgeone makers deploy` builds automatically — there
is no separate `nest build` or `makers build` step first.

```bash
edgeone makers dev
edgeone makers deploy -n <project-name>
```

These are developer-machine commands. In a hosted agent environment the host
supplies credentials and the project name: the agent does not run
`login`/`link`/`env`, does not pass `-t`/`--token`, and does not install or
upgrade the CLI. Non-interactive runs use the credential the host injects.

The deploy command above does **not** pass `--platform`. That flag is only
deployment attribution from the `makers-cli` skill, not a NestJS requirement;
use the deploy command your host provides, and check
`edgeone makers deploy --help` on the installed binary before relying on any
flag. From `1.7.8-beta.3`, `-e preview` may be the first deployment; earlier
builds required a production deploy first.

The preview domain printed after deployment requires authentication: open the
full link including the `eo_token` query parameter once to obtain a cookie
(valid 3 hours), after which the site is reachable normally.

## Runtime limits

- **Only `/tmp` is writable**; every other path is read-only. Point any
  file-backed state at a `/tmp` directory (the platform guide sets an app data
  directory to `/tmp/app-data` in the entry). Read platform environment values
  through `context.env` as the `makers-cloud-functions` skill requires.
- **Node 20**: built-ins introduced in Node 22+, such as `node:sqlite`, are not
  available. The CLI's esbuild targets are transpilation settings, not the
  runtime version.
- **No resident process**: instance recycling stops timers. `@nestjs/schedule`
  jobs and similar in-process cron work cannot be used for scheduled work.
- **Only `@nestjs/platform-express`**: `getInstance()` must be a `(req, res)`
  function, so Fastify and non-HTTP transports are out. Microservices,
  WebSockets and other long-lived connections have no server to attach to, and
  the CLI does not call `app.close()` — manage their lifecycle in your own code.
- **No full cross-file type checking**, project references,
  composite/incremental builds, declaration output or source maps in the build
  transform.
- **No framework 404 page, adapter or asset-prefix slot**. Unmatched routes
  return a 404 JSON response from the generated server.

## Troubleshooting

| Symptom | Most likely cause |
|---------|------------------|
| Every route silently returns 404 | entry not detected: missing `export default app`, plain filename instead of `[[name]].ts`, or a namespace import |
| `app is not a function` | Express matched before Nest in the import graph — an older CLI without the Nest-first ordering |
| `EADDRINUSE` on the second request | a leftover `listen()` call, or one on a variable not named `app` |
| `Cannot find module 'rxjs'` at runtime | peer dependency not installed (or a CLI before the peer-copy fix) |
| Injected values are `undefined`, validation does nothing | missing decorator metadata: tsconfig flags, missing `reflect-metadata` import, or an older CLI |
| `Nest cloud functions need "typescript"` | `typescript` is not resolvable from the project root |
| Build fails reading tsconfig | no root `tsconfig.json`, or it cannot be parsed (check `extends` and comments) |
| `exports.default` instead of the app | a local CommonJS build outside the CLI transform; the builder forces `module: ESNext` |
| Routes see an extra `/api` | `setGlobalPrefix('api')` or old manual prefix stripping left in place after the entry directory was consumed |
| Writes fail with a read-only filesystem | writing somewhere other than `/tmp` |
