---
name: edgeone-makers-cli
description: >-
  EdgeOne Makers CLI command reference.
  Use when running `makers` CLI commands for dev, build, deploy, env management.
metadata:
  author: edgeone
  version: "1.3.0"
---

# EdgeOne Makers CLI Reference

> 🗄️ **Databases use the same CLI.** Creating, binding, inspecting, or deleting a PostgreSQL database and running SQL are done with `makers db …`. Read [makers-database → cli.md](../skills/edgeone-makers-tools/references/makers-database/references/cli.md) for the command table, the agent rules (`--json`, `--yes`, `--all`), and its error codes.

## Install

Install and verify the CLI as described in [makers-setup](../skills/edgeone-makers-tools/references/makers-setup/SKILL.md): floor `>= 1.0.2` for every command, and stop if that release is not yet available — do not repeatedly install or continue on an older CLI. Writing code or reading guidance does not require installing it.

## Login, workspace switching and project targets

### Execution modes

- **Standalone Skill**: execute native CLI in the actual project root after setting `PAGES_SOURCE=skills`. MCP is optional; do not require an expert team, connector or MCP server. Keep `agent` interaction for user choices, not automatic paid-workspace selection.
- **When equivalent MCP tools are available**: use `account_info`, `edgeone_workspace` and `deploy_folder`; keep exact IDs internal. Native CLI remains available for actions without an equivalent tool. Missing MCP alone is not an error for standalone use.
- **Connector already authenticated**: do not repeat installation or browser login merely because a Skill starts. Connector auto is an explicit bootstrap policy, not this Skill's default and not permission to use its selected workspace. Handle `selection_required` by asking for a business target. Do not infer it from plan, order or current selection.

### Choose the correct action

| User intent | Native command | Effect |
|---|---|---|
| Login when unauthed, target unknown | `makers login --interaction agent` | Browser authentication, then conversation selection if required |
| Complete the pending login | `makers login --interaction agent --session <sessionId> --workspace <workspaceId>` | Uses the original one-use result in the original directory; normally no second browser login |
| List workspaces | `makers workspace list --json` | Discover IDs, names and usability (`usable`, `current`, `linked`, `cached`); do not use for silent first-login orchestration |
| Choose among current-account workspaces | `makers workspace list --json`, then `makers workspace use <workspaceId> --json` | Reuses the token saved for that workspace; `workspace use` has no `--interaction` or `--session` flag |
| Sign in to a known workspace with no saved token | `makers login --workspace <workspaceId> --interaction agent --json` | Browser authentication for that workspace; a missing workspace fails with `WORKSPACE_NOT_FOUND` |
| Switch account | `makers switch --json` | New account authentication; not a workspace switch. It has no `--interaction` or `--session` flag; with `PAGES_SOURCE=skills` a workspace choice comes back as `selection_required` |

Use the exact chosen ID, not a guessed ID from a name. On `selection_required`, stop business operations and ask the user by available workspace names. If sessionId is present, retain it internally and continue with the pending-login command above in the same directory. If absent, issue `workspace use` with the chosen ID without inventing a session. Browser waiting links or exit 0 are not login success. Verify the final result and effective identity before continuing the original task. `already_logged_in` means the account is signed in and no workspace was named; it does not confirm a workspace switch — use `workspace use`, and run `login --workspace` only for a workspace that has no saved token. Do not logout as a normal switching strategy.

For a known target while unauthed, the login command may include `--workspace <workspaceId>`. For an account already authenticated, try `workspace use` first: `login --workspace` always opens a new browser login for that workspace. `--site` selects the login site: `china`, `global`, or `sso`. Without it the CLI opens the **China site** login page, and accounts are not shared between the China site and the international site — pass `--site global` for an international-site account and `--site china` for a China-site account, and ask the user which one when it is unknown. Do not guess the site from the desired project area. Allow the normal browser opener; use `--no-browser` only when a confirmed host owns opening the link. Keep the browser callback listener alive until the CLI returns its final result.

### Verify identity and credentials

`makers whoami --json` is read-only: authenticated: true means authenticated; authenticated: false means explicitly unauthed; authenticated: null means verification failed. A network, service or local-file error must not trigger automatic relogin. Authentication success alone does not confirm a new business target. For an existing directory association, preserve its owning project/workspace; use cached owning-workspace credentials or targeted authentication as directed by the CLI, rather than re-linking to the global selection.

A global selection does not overwrite a local credential or shell token. After switching, verify the effective workspace in the same project directory. If it is still the old workspace, check only whether explicit environment credentials or local auth are in effect, without printing their contents; explain the mismatch and obtain consent to correct the credential source. Do not delete `.edgeone/auth.json`, alter an external token, or repeatedly relogin to bypass it. `--local` additionally persists credentials in the project and may also update global state; it is not local-only or a guarantee of avoiding home writes. Use it only when explicitly needed and authorized. Do not read or copy private credential caches, persist another `.edgeone/.token`, or print secrets. Browserless CI continues to use safely injected tokens (`MAKERS_API_TOKEN` or `-t <token>`); do not force a browser or ask unattended jobs for a token in chat. A token is checked against the China site unless a login saved on that machine records another region, so an international-site token on a clean machine fails with `The Token usage region is incorrect.`. Sign in once in the project directory with `makers login --site global --local` first: it stores the site in `.edgeone/auth.json`, and injected tokens are then checked against that site.

### Change the project's deployment target

`.edgeone/project.json` records the directory association; `edgeone.json` is application configuration. A global switch does not migrate that project. Ordinary redeployment omits replacement names. To send an existing local project to another workspace, confirm the target workspace/name and whether to link existing or create new, then switch/authenticate it. With MCP use `edgeone_workspace scope=project` or `edgeone_project_link`, including confirmed=true and the original linkedProject.ProjectId snapshot. Native CLI remains fully supported:

```bash
# Existing project in the confirmed workspace; does not create or pull env
makers link -n <projectName> --mode link_existing --skip-env-sync --expected-workspace <workspaceId> --json
# New project only after separate creation consent
makers link -n <projectName> --mode create_upload --skip-env-sync --expected-workspace <workspaceId> --json
```

Re-read the association before a change; stop if it changed since confirmation. Verify the saved target matches the command result before deploying. Preserve the original cloud project and data. Never delete/edit project.json or copy the project into another directory to bypass its association. `PROJECT_ALREADY_EXISTS`, `PROJECT_NOT_FOUND`, `WORKSPACE_MISMATCH`, and `LINK_CANCELLED` distinguish conflict, missing target, a credential from another workspace, and actual cancellation. A failed lookup surfaces as the request's own error, never as `PROJECT_NOT_FOUND`. Do not assume a network failure means absence, or automatically rename/change modes/retry creation. Pulling/overwriting env is a separate user-approved operation.

### Retry and approval boundaries

Use separate commands for identity check, login/switch, association and deployment. Do not pipe authentication or deployment into `tail`/`head` or chain unrelated actions behind it: retain the actual exit code and structured output. A host's approval may re-run an entire command after partial execution. If a one-use login result might already have been consumed, do not replay the consumed result or combine fresh browser login and resume into a repeatedly retried shell command. Inspect the effective identity first. If the selected workspace is already verified, continue without another login. Otherwise report the original safe failure and request the necessary approval/recovery; a genuinely missing/expired/consumed result needs a new user-authorized authentication flow. This guidance does not fix the CLI's consume-then-save failure and does not guarantee first-attempt success under file-policy denial. Never disable the sandbox or change file permissions to bypass a denial.

Keep customer messages concise: login link, neutral workspace names, concrete outcome. Do not expose sessionId/workspaceId, raw JSON, token paths or retry mechanics unless explicitly asked. The user need not say “continue” after making a choice; continue the original authorized task after verification.

## Commands

| Command | Description |
|---------|-------------|
| `makers dev` | Start local dev server (agent runtime + frontend) |
| `makers build` | Build agents + frontend into `.edgeone/` |
| `makers deploy --platform <platform>` | Build and deploy to EdgeOne Makers |
| `makers deploy --platform <platform> -n <name>` | Deploy as a new project |
| `makers deploy --platform <platform> -t <token>` | Deploy with API token (CI/headless) |
| `makers deploy --platform <platform> -e preview` | Deploy to preview environment |
| `makers deploy --platform <platform> --anonymous --json` | Deploy without login; claim later (this Skill requires CLI ≥ 1.0.2) |
| `makers deploy --platform <platform> --anonymous --site china\|global --json` | Anonymous deploy to a specific site (omit `--site` to auto-detect by IP) |
| `makers claim --sid <token>` | Claim an anonymously-deployed project (requires login) |
| `makers link` | Link local project to remote EdgeOne project |
| `makers env pull` | Pull remote env vars to local `.env` |
| `makers env set <KEY> <VALUE>` | Set a remote environment variable |
| `makers env list --mask` | List remote environment variables; `--mask` hides all but the last 4 characters of each value, without it the values are printed in plain text |
| `makers env delete <KEY>` | Remove a remote environment variable |
| `makers login` | Login (browser-based) |
| `makers login --site china` | Login to China site |
| `makers login --site global` | Login to Global site |
| `makers login --claim --local --json` | Background listener: prints the login+claim link on stderr, then auto-links the claimed project |
| `makers whoami` | Check current login status |
| `makers project …`, `makers deployment …` | Inspect projects and deployments; `makers help project` and `makers help deployment` list the subcommands |
| `makers db …`, `makers api …` | PostgreSQL management and raw Makers API calls — see [makers-database](../skills/edgeone-makers-tools/references/makers-database/SKILL.md) |

> This Skill requires CLI `>= 1.0.2` for anonymous deploy and `claim` as well as other commands. The claim parameter is `--sid` (the anonymous token); `-t` is the account API token — they are different credentials. Tell the user the link expires in 60 minutes; never show the raw `expiresAt`. The claim link you present is the one `makers login --claim --json` prints on stderr, not the bare `claimUrl` in the deploy JSON. Details: [makers-deploy/references/anonymous-deploy.md](../skills/edgeone-makers-tools/references/makers-deploy/references/anonymous-deploy.md).

## Deployment platform attribution

Before every CLI deployment, replace `<platform>` in the examples with a literal value from the confirmed host context:

| Confirmed host | Platform label |
|---|---|
| WorkBuddy | `skill-workbuddy` |
| Claude Code | `skill-claude` |
| Cursor | `skill-cursor` |
| Codex | `skill-codex` |
| CodeBuddy | `skill-codebuddy` |
| Doubao (豆包) | `skill-doubao` |
| Host not identified | `skill-unknown` |

Do not infer the host from the model, application SDK, installed directories or tool names. SkillHub is a distribution channel, not a runtime host. Do not ask the user solely for attribution; use `skill-unknown` when the host is not explicitly identified. Never execute the literal `<platform>` placeholder.

Pass `--platform` on **every** authenticated, anonymous, preview and subsequent deployment, including after claiming. The parameter is deploy-only, supported by `makers deploy`; do not append it to login, whoami, dev, build, link, env or claim. It does not select an API site, workspace, runtime or credentials. Source precedence is `--platform` > `PAGES_SOURCE` > `cli`; do not change `PAGES_SOURCE` to a platform label.

**Capability gate:** run `makers deploy --help` on the actual CLI on PATH and require `--platform` before deployment. The `>= 1.0.2` baseline and pinned `1.0.2` install are not proof of `--platform` support. If missing, explain that the pinned `1.0.2` public release exposing this flag is required, upgrade, and verify help again. If that release is unavailable, stop; do not silently drop `--platform`, repeatedly reinstall the old pin, or assume a local development build is publicly released.

MCP tools do not inherit CLI flags; they take a separate `platform` field with their own labels. `create_project`, `deploy` and `complete_upload` document an optional `platform` field for the same purpose, under the same host rule: do not infer the host, and do not invent a field that the tool being called does not document.

| Confirmed host | MCP platform label |
|---|---|
| WorkBuddy | `mcp-workbuddy` |
| Doubao (豆包) | `mcp-doubao` |
| Claude Code | `mcp-claude-code` |
| Codex | `mcp-codex` |
| Cursor | `mcp-cursor` |
| CodeBuddy | `mcp-codebuddy` |

Pass `platform` on every MCP call that documents it, and always on `create_project`: a project's source is recorded only when the project is created and cannot be added by a later deployment. Omit it when the host is not identified. CLI and MCP labels are not interchangeable: never pass a `skill-*` label to MCP or an `mcp-*` label to `--platform`. If the connected server's tool schema has no `platform`, do not invent parameters or claim host-specific attribution, and do not repeat a completed deployment solely to add a label.

## Environment Variable

Set `PAGES_SOURCE=skills` before any `makers` command; see [makers-setup](../skills/edgeone-makers-tools/references/makers-setup/SKILL.md#set-the-environment-variable).

## Common Workflows

### First-time setup

Install and check capabilities, then follow the login/target flow above; these are separate steps, not a script to run blindly. Pure local previews do not need login when they use no credentialed services. For cloud-backed work, wait for target confirmation and verified association before running dev. Pull env only after confirmation of the correct target and local overwrite.

```bash
export PAGES_SOURCE=skills
makers whoami --json
# If explicitly unauthed, complete agent login and user selection first
makers login --interaction agent
# After the desired project is confirmed and linked
makers dev --skip-env-sync
```

### Deploy
```bash
PAGES_SOURCE=skills makers deploy --platform <platform>
```

### Set env vars for production
```bash
makers env set WSA_API_KEY "your-key"
makers env set SUPABASE_URL "https://xxx.supabase.co"
```

## Typed config (`edgeone.config.ts`)

Write `edgeone.config.ts` with `defineConfig` from `@edgeone/types/config`:

```ts
// edgeone.config.ts
import { defineConfig } from '@edgeone/types/config';

export default defineConfig({
  outputDirectory: 'dist',
  buildCommand: 'npm run build',
  nodeVersion: '20',
});
```

`edgeone compile` transpiles `edgeone.config.ts` → `edgeone.json`; `edgeone schema`
writes `edgeone.schema.json` locally for IDE validation. The CLI is self-contained —
no need to install `@edgeone/types` just to run these commands.
