# Command Reference

Require a verified signed-in account before publishing or uploading to EdgeOne, through CLI or MCP. An access, edit or delete token is not a publisher account. If authentication is unavailable, stop cloud publishing; local development may continue. Preserve the confirmed project and workspace, and obtain consent before persisting credentials or changing targets.

## Contents

- [Edge/Node Functions Initialization](#edgenode-functions-initialization)
- [Local Development](#local-development)
- [Environment Variables](#environment-variables)
- [Project Linking](#project-linking)
- [Token Management](#token-management)
- [Full Command Reference (Makers)](#full-command-reference-makers)
- [Makers Commands (Agent Projects)](#makers-commands-agent-projects)
- [Non-Interactive Flags](#non-interactive-flags)

## Edge/Node Functions Initialization

For projects needing server-side functions, run before first deploy:

```bash
edgeone makers init
```

Pure static projects skip this.

## Local Development

```bash
edgeone makers dev    # http://localhost:8088/
```

## Environment Variables

```bash
edgeone makers env ls          # List all
edgeone makers env pull        # Pull to local .env
edgeone makers env add KEY val # Add
edgeone makers env rm KEY      # Remove
```

## Project Linking

Read the [deployment login entry](../SKILL.md#login), which routes to the single makers-cli login/workspace flow, before authentication, switching or changing a target. Standalone native CLI is supported; MCP is optional. `.edgeone/project.json` is the association, not `edgeone.json`.

```bash
# After confirming the existing target and actual workspace
edgeone makers link --name <project> --mode link_existing --skip-env-sync --expected-workspace <workspaceId> --json
```

Creating instead requires explicit creation consent and create_upload mode. Do not delete the association or create in another directory to bypass it.

## Token Management

Credentials are managed by CLI or securely injected into the process environment. Do not read or copy its private cache or write a separate token file. Global workspace switching does not replace an explicit environment or project-local credential; verify effective identity in the original directory and ask before changing its source. Local persistence is opt-in, not a sandbox permission workaround. See the shared flow for one-use result handling after failed approval re-runs.

## Full Command Reference (Makers)

| Action | Command |
|--------|---------|
| CLI prerequisite | Preinstalled CLI ≥ 1.7.7; [official setup documentation](https://www.npmjs.com/package/edgeone#readme), prepared outside this plugin |
| Check version | `edgeone -v` (require ≥ 1.7.7 for all CLI execution; if the public package is unavailable, stop and explain rather than retrying installs) |
| Login (desktop, unknown target) | `edgeone login --interaction agent` |
| Login (China, explicit site) | `edgeone login --site china --interaction agent` |
| Login (Global, explicit site) | `edgeone login --site global --interaction agent` |
| Complete pending login | `edgeone login --interaction agent --session <sessionId> --workspace <workspaceId>` |
| Choose workspace | `edgeone workspace use --interaction agent` |
| Switch/confirm workspace | `edgeone workspace use <workspaceId> --interaction agent` |
| Continue pending switch | `edgeone workspace use <workspaceId> --interaction agent --session <sessionId>` |
| Discover workspaces | `edgeone workspace ls --json` |
| View login info | `edgeone whoami --json` after verifying CLI ≥ 1.7.7 and actual JSON capability |
| Logout (only when requested, not workspace switching) | `edgeone logout` |
| Switch account | `edgeone switch --interaction agent` |
| Init functions | `edgeone makers init` |
| Local dev | `edgeone makers dev` |
| Link project | `edgeone makers link` |
| Link (non-interactive) | `edgeone makers link --name <project> -t <token>` |
| Deploy | `edgeone makers deploy --platform <platform>` |
| Deploy new project | `edgeone makers deploy --platform <platform> -n <name>` |
| Deploy preview | `edgeone makers deploy --platform <platform> -e preview` |
| Deploy with token | `edgeone makers deploy --platform <platform> -t <token>` |
| Deploy (JSON, Agent/CI) | `edgeone makers deploy --platform <platform> -n <name> -t <token> --json` |

## Makers Commands (Agent Projects)

For projects with `agents/` directory (AI Agent endpoints). `edgeone makers` commands auto-handle agent runtime build.

| Action | Command |
|--------|---------|
| Makers dev (interactive) | `edgeone makers dev` |
| Makers dev (non-interactive) | `edgeone makers dev --name <project> --skip-env-sync -t <token>` |
| Makers dev (custom port) | `edgeone makers dev --port 3000` |
| Makers link | `edgeone makers link --name <project> -t <token>` |
| Makers deploy | `edgeone makers deploy --platform <platform> -n <name> -t <token>` |
| Makers deploy (JSON) | `edgeone makers deploy --platform <platform> -n <name> -t <token> --json` |
| Makers deploy (preview) | `edgeone makers deploy --platform <platform> -n <name> -t <token> --json -e preview` |
| Makers env pull | `edgeone makers env pull -t <token>` |
| Makers env set | `edgeone makers env set <KEY> <VALUE>` |

## Non-Interactive Flags

| Flag | Applies to | Purpose |
|------|-----------|---------|
| `--name <project>` / `-n` | dev, link, deploy | Skip interactive project selection |
| `--skip-env-sync` | dev | Skip "sync env vars?" prompt |
| `-t <token>` | dev, link, deploy, env | Token auth (skip browser login) |
| `--json` | deploy | Machine-readable JSON output (single line) |
| `--platform <platform>` | deploy only | Deployment attribution; replace with the confirmed host label from [deployment environment setup](../SKILL.md#environment-setup). Explicit value overrides `PAGES_SOURCE`; verify CLI help exposes it. |
| `--port <number>` | dev | Custom frontend port |
| `-e preview\|production` | deploy | Target environment |

**Credential precedence** is resolved by CLI: explicit argument / environment, project-local auth, then global login. Directory association may select its owning workspace for project operations. The flag examples describe syntax only, not permission to expose tokens in chat or command logs; prefer secure environment injection and preserve existing sources unless the user authorizes a change.
