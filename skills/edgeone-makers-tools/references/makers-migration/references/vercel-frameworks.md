# Framework migration

## Contents

- [Select the active configuration](#select-the-active-configuration)
- [Framework matrix](#framework-matrix)
- [Next.js](#nextjs)
- [Astro](#astro)
- [SvelteKit](#sveltekit)
- [Nuxt](#nuxt)
- [Vite and static sites](#vite-and-static-sites)
- [Dependency and build verification](#dependency-and-build-verification)

## Select the active configuration

Use the current framework capability linked from the migration entrypoint to
confirm version compatibility and adapter floors. Preserve the existing framework
version, package manager, rendering mode and business options. Inspect conditional
configs, imported presets and workspace roots; do not overwrite config wholesale.
Remove Vercel-only build/deploy commands after mapping their required behavior.

## Framework matrix

| Framework | Vercel artifact to remove | Makers target |
|---|---|---|
| Next.js | `vercel build`, `.vercel/output` override | Native builder, normal `next build`, `.next`; static export uses `out` |
| Astro server / per-page SSR | `@astrojs/vercel`, adapter options | `@edgeone/astro`, adapter output `.edgeone` |
| Astro fully static | Vercel adapter, if inactive/unneeded | Native `astro build`, `dist` or existing static outDir |
| SvelteKit SSR | `@sveltejs/adapter-vercel` or active adapter-auto | `@edgeone/sveltekit`; omit outputDirectory override |
| SvelteKit fully prerendered | Confirm every route is static | Keep adapter-static only for a proven full static export |
| Nuxt SSR | Explicit Nitro Vercel preset and `NITRO_PRESET` env | Native builder, `.output`; no EdgeOne adapter |
| Nuxt static | Vercel build wrappers | Existing generate script, `.output/public` |
| Vite SPA | Vercel-only commands/output/routing | Existing Vite build, `dist` or actual configured outDir |
| Static site | Vercel builders/output overrides | Actual generator output; preserve existing build command |

## Next.js

Keep `app/api`, `pages/api`, route handlers, middleware, server actions and unrelated
`next.config` settings in place. `api/` at project root is a separate Vercel function
surface: inventory it rather than confusing it with `pages/api`.
Preserve Next redirects/rewrites/headers by default. The OpenNext adapter converts
Next's route manifest into handler routes; verify the actually invoked adapter,
generated config and preview behavior through the config reference before choosing
any platform fallback. Do not duplicate rules or flatten conditional/phased rewrites.

Do not convert a Vercel Edge page's `runtime = 'edge'` to Node by deletion. Inventory
edge pages and ISR (`revalidate`, on-demand revalidation, caching assumptions) for
manual migration review. This MVP restriction does not say Next ISR is unsupported
on Makers; ordinary Next rendering remains governed by the current framework guide.

If preview asset-prefix configuration is needed, preserve the app's existing
`assetPrefix` semantics and use `EDGEONE_PREVIEW_ASSET_PREFIX` only for the local host
that requires it. Do not impose preview-only navigation rewrites on an unrelated
existing application. Test navigation in the actual preview environment.

## Astro

For server output or any `prerender = false` route, replace the Vercel adapter:

```javascript
import { defineConfig } from 'astro/config';
import edgeone from '@edgeone/astro';
export default defineConfig({ output: 'server', adapter: edgeone() });
```

Add the compatible EdgeOne adapter version, remove only the unused Vercel dependency
and preserve integrations, Markdown, aliases and rendering choices. Translate
include/exclude file options only if their target semantics match. Vercel ISR/image
options require review; copying adapter options blindly is not a migration.
Astro 7 requires `@edgeone/astro >= 1.2.0`; use the active framework guide for other
version sets. A fully static site needs no server adapter; do not force SSR just
because Vercel used an adapter. Test any API/middleware/prerender exception.

## SvelteKit

Replace the adapter at the location actually used by the current SvelteKit config:

```javascript
// Existing svelte.config.js, when sveltekit() in Vite takes no options
import adapter from '@edgeone/sveltekit';
export default { kit: { adapter: adapter() } };
```

If the existing Vite `sveltekit({ ...options })` supplies config, add the adapter
there. That configuration can supersede `svelte.config.js` entirely; two configs
are not merged. Keep preprocessors, aliases, paths and route options. Remove
Vercel-only runtime/region/ISR options only after recording their effects.
Do not set `outputDirectory` to `.vercel/output` or a guessed `.svelte-kit` path.

## Nuxt

Remove only explicit `nitro.preset: 'vercel'/'vercel-edge'` and the corresponding
`NITRO_PRESET` build env override. Let the Makers builder select the deployment
preset; do not replace it with a guessed `edgeone` string. Keep Nitro/server routes,
modules and runtimeConfig. In particular `server/api/` is framework-native and is
not moved to Cloud Functions. Preserve ssr/generate choice and actual output.
Review Layers, Nuxt image optimization and Vercel-specific routeRules against
the current platform support guide before declaring success.

## Vite and static sites

No server adapter is needed for plain Vite React/Vue SPAs or static output.
Confirm actual build outDir and public base path. Preserve deep-link routing with
a targeted fallback that does not intercept standalone APIs, Blob reads or assets.
Static generators keep their 404 output; a SPA catch-all belongs to the client
router and must not be shadowed by a root `404.html`.
No build script is required for already-built static assets: declare the actual
directory without introducing an npm build or changing the page content.

## Dependency and build verification

Use the project's existing lockfile; do not create npm's lockfile in a pnpm/yarn
project. Preserve compatible versions and unrelated dependencies. Keep Analytics
and Speed Insights until the plan explicitly approves removal; source imports,
components, wrappers and lockfile then change together. An inactive adapter in a
lockfile is not sufficient reason to rewrite business imports.

Run the Makers build after edits, then verify adapter output and a deployed preview.
The framework's dev server can work perfectly with the wrong deployment adapter.
Record build, framework and adapter version results without exposing env values.
