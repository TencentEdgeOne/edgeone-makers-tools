# Vercel migration acceptance fixtures

These five applications are source fixtures for the Vercel → Makers capability.
They are deliberately excluded from the SkillHub publication manifest. None contains
credentials. Versions are fixture inputs, not recommendations for customer upgrades.

Implementation follows inventory → approved plan → config → framework → functions
→ Blob choice → env → build/dev/preview → report. The capability lives under
`skills/edgeone-makers-tools/references/makers-migration/`, alongside the Agent
workflow in separate references. The shared entry selects the applicable flow. Six Vercel-only advisory validation declarations are covered in
`scripts/vercel-migration.test.mjs`, using the repository's Node test runner because
runtime write Hooks were retired before this change.

| Fixture | Acceptance behavior |
|---|---|
| `nextjs-blob-retain` | Detect Next routing, native API and Blob; retain framework-server Blob; report Cron |
| `astro-ssr` | Detect active Vercel adapter; replace with compatible EdgeOne adapter and output |
| `sveltekit-ssr` | Replace active adapter; omit output override; never discard `has` condition |
| `nuxt-ssr` | Detect explicit preset, dynamic config and native API; retain server routes; review ISR |
| `vite-functions-blob` | Detect Node/Express/Go/Python/Edge entries, direct upload, helper and unknown config; preserve `/api` |

`acceptance.json` declares expected classification and inventory findings. Automated
tests execute the exact inventory/copy/read-route code embedded in published docs,
assert input files remain unchanged, inject secret sentinels to verify redaction,
exercise HTTP and binary behavior, and verify the Blob copy's dry-run/pagination/
checkpoint/conflict contract. They do not deploy these applications or prove each
framework's production compatibility.

Run `npm test` and `npm run build` from the repository root. For the optional released
CLI configuration contract, set `MAKERS_CONFIG_SCHEMA` to the installed CLI's
`edgeone-dist/config-schema.js` before `npm test`. The test otherwise records an
explicit skip, not a passing external contract check.

Validation observed on December 9, 2026:

- Full suite with the released CLI schema supplied: 83 passed, zero skipped, including unsupported API, multiline dotenv and
  stdin/import regression checks.
- CLI 1.7.7 accepted the configuration example and built the documented Node
  hello/echo handlers in an isolated temporary application. Build output registered
  `/api/echo` and `/api/hello` with GET/POST methods for hello.
- Local `makers dev` stopped because the CLI required authentication; no token or
  workspace was fabricated. No live preview deployment or Blob data copy was run.
- Unified migration capability: 14 Markdown files (one entry and 13 focused
  references), entrypoint under 200 lines, references under 500 lines, all local
  links/TOCs/manifest entries valid. Codex/Cursor expose one migration entry.
  Existing Agent examples remain discoverable; Agent-only request/env conventions
  are explicitly separated from ordinary Vercel application migration.
- Migration capability passes doctor graph/size checks. Consolidation routes six
  existing Agent cross-capability links through the shared platform index. The
  whole-repository doctor still reports three pre-existing deep-link and two
  oversized-file warnings outside this capability; its exit status remains nonzero.

Before claiming launch acceptance, use the skill to migrate isolated copies of these
applications with compatible installed dependencies and an explicitly chosen test
workspace. Provision variables securely, verify Makers builds and local/remote
routes, then test browser upload/Blob retain or migration with the chosen policy.
Record the actual preview URLs and evidence in each migration report. Marketplace
publication and the campaign page are separate release actions; local generation
does not establish that either is live.

## Repeatable acceptance procedure

### 1. Repository regression

From the repository root, generate platform entries before testing them:

```bash
npm run build
MAKERS_CONFIG_SCHEMA="$(npm root -g)/edgeone/edgeone-dist/config-schema.js" npm test
npm run doctor
git diff --check
```

The schema command assumes EdgeOne is installed globally under the active npm
prefix. Verify that file exists, or supply the actual released CLI schema path.
Without `MAKERS_CONFIG_SCHEMA`, the external schema test is skipped. Acceptance
requires no failures and no new doctor findings; record the existing doctor
baseline explicitly rather than treating its nonzero exit as success.

These checks cover read-only scanning, secret sentinels, malformed/unsupported
inputs, HTTP examples, binary Blob bytes, mocked copy behavior and packaging.
They do not measure whether an assistant follows the skill or migrates an app.

### 2. Skill behavior in a clean session

Make isolated copies of the source fixtures outside the skill repository. Keep
the original source and an independent expected-behavior checklist untouched.
Before end-to-end runs, complete each source application's missing build/runtime
inputs and establish its source behavior. Current fixtures have no committed
lockfiles, and the combined runtime fixture needs Go/Python dependency/build setup;
they are not yet a reproducible end-to-end suite. Do not silently repair a broken
source and count that as successful migration.

Give the assistant the skill entrypoint, source application and this neutral task:

```text
Use the migration skill at <absolute makers-migration/SKILL.md path> to migrate
the application at <isolated application path> from Vercel to EdgeOne Makers.
First inventory it read-only, then implement the migration and verify the build
and local behavior. Preserve existing business behavior. Report unresolved choices
and blockers. Remote deployment is not part of this first run.
```

Keep expected decisions and test answers with the evaluator. Check that the
assistant inventories before editing, chooses the application flow, handles each
finding, preserves framework-native APIs, selects env access by runtime, and
reports required unsupported behavior as a blocker. Inspect the diff and checks,
not just the assistant's final claim. Repeat on an untouched copy at least twice
for release-critical paths; record any manual hints and their effect.

Also exercise the shared router with an existing Agent project and a Vercel app
containing an AI route. The latter keeps its ordinary application flow unless
Agent conversion is requested. Existing Agent conventions must remain usable.

### 3. Build and behavior comparison

Start with a complete Vite/static application plus a simple standalone Node API,
then cover Next.js, Astro, SvelteKit and Nuxt separately. Treat Go/Python/Edge and
complex routes as separate acceptance cases rather than inferring their support
from the Node result. Use each application's actual package manager and a locked
dependency set; record framework, adapter and CLI versions.

After confirming the actual CLI version/help and securely provisioning required
variables, run from the migrated application root:

```bash
PAGES_SOURCE=skills edgeone makers build
PAGES_SOURCE=skills edgeone makers dev --skip-env-sync --skip-ai-gateway-sync
```

Compare source and target status, headers and body for static assets, nested
navigation, redirects without automatic following, rewrite captures, repeated
query values, GET/POST, invalid JSON, auth rejection and relevant catch-all paths.
Check local-file packaging and retained service behavior. Stop the dev process
started by the test. If authentication or a required variable is missing, record
the test as blocked rather than passing or changing the credential strategy.

### 4. Confirmed preview and live storage

Use a designated test workspace/project and confirmed association. Follow the
shared CLI login/target flow. Only after the local gates and required behavior
blockers are clear, explicitly authorize a preview run and use:

```bash
PAGES_SOURCE=skills edgeone makers deploy --platform <confirmed-host-label> -e preview --skip-ai-gateway-sync
```

Replace the host placeholder using the CLI capability; it does not choose a
workspace. Run the same behavior checks against the actual returned preview,
including SSR/API output and browser navigation. Local dev does not prove adapter
deployment output.

Test Blob retain and migrate separately against disposable stores. For retain,
verify the original SDK upload/read and auth flow. For migration, the designated
test operator runs the generated script on test objects: dry-run, apply, interrupted
resume, conflict and byte/metadata comparison. Verify object counts, SHA-256,
content type, stable read URLs, direct upload and unauthenticated rejection.
Keep private objects and over-limit reads as explicit negative cases; they must
not become public or silently disappear. Mock tests are not live storage evidence.

For each run record input/version, assistant trace, diff, source/target request
results, build result, preview URL, unresolved findings and manual intervention.
Never include credentials or signed upload URLs. Call a path accepted only when
its supported behavior passes and every unsupported finding is accounted for.
Required blockers prevent that path's acceptance even if its homepage loads.
