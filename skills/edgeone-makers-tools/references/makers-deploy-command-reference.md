# Command Reference

## Contents

- [Edge/Node Functions Initialization](#edgenode-functions-initialization)
- [Local Development](#local-development)
- [Environment Variables](#environment-variables)
- [Project Linking](#project-linking)
- [Token Management](#token-management)
- [Full Command Reference (Makers)](#full-command-reference-makers)
- [Makers Commands (Agent Projects)](#makers-commands-agent-projects)
- [Non-Interactive Flags](#non-interactive-flags)
- [Anonymous Deploy](#anonymous-deploy)

## Edge/Node Functions Initialization

In a terminal, `makers init` offers to create function and agent examples:

```bash
makers init
```

Without a terminal (`makers init --json`) it only creates `.gitignore` and no examples, so an agent creates `cloud-functions/` itself — see the `makers-cloud-functions` Skill. Pure static projects skip this.

## Local Development

```bash
makers dev    # http://localhost:8088/
```

## Environment Variables

```bash
makers env list --mask     # List all; --mask keeps only the last 4 characters of each value, plain text without it
makers env pull            # Pull to local .env
makers env set KEY val     # Add or update
makers env delete KEY      # Remove (asks for confirmation; --yes skips it)
```

## Project Linking

Read the [deployment login entry](makers-deploy.md#login), which routes to the single makers-cli login/workspace flow, before authentication, switching or changing a target. Standalone native CLI is supported; MCP is optional. `.edgeone/project.json` is the association, not `edgeone.json`.

```bash
# After confirming the existing target and actual workspace
makers link --name <project> --mode link_existing --skip-env-sync --expected-workspace <workspaceId> --json
```

Creating instead requires explicit creation consent and create_upload mode. Do not delete the association or create in another directory to bypass it.

## Token Management

Credentials are managed by CLI or securely injected into the process environment. Do not read or copy its private cache or write a separate token file. Global workspace switching does not replace an explicit environment or project-local credential; verify effective identity in the original directory and ask before changing its source. Local persistence is opt-in, not a sandbox permission workaround. See the shared flow for one-use result handling after failed approval re-runs.

## Full Command Reference (Makers)

| Action | Command |
|--------|---------|
| Install CLI | `npm install -g @edgeone/makers@1.0.2` |
| Check version | `makers -v` (require ≥ 1.0.2 for all CLI execution; if the public package is unavailable, stop and explain rather than retrying installs) |
| Login (desktop, unknown target) | `makers login --interaction agent` |
| Login (China, explicit site) | `makers login --site china --interaction agent` |
| Login (Global, explicit site) | `makers login --site global --interaction agent` |
| Complete pending login | `makers login --interaction agent --session <sessionId> --workspace <workspaceId>` |
| Discover workspaces | `makers workspace list --json` |
| Choose workspace | `makers workspace list --json`, then `makers workspace use <workspaceId> --json` |
| Switch/confirm workspace | `makers workspace use <workspaceId> --json` (reuses the token saved for that workspace) |
| Sign in to a workspace with no saved token | `makers login --workspace <workspaceId> --interaction agent --json` |
| Login + claim anonymous project | `makers login --claim --local --json` (with user consent, run in background after an anonymous deploy; prints the login+claim link on stderr, then waits) |
| View login info | `makers whoami --json` after verifying CLI ≥ 1.0.2 and actual JSON capability |
| Logout (only when requested, not workspace switching) | `makers logout` |
| Switch account | `makers switch --json` |
| Init functions | `makers init` |
| Local dev | `makers dev` |
| Link project | `makers link` |
| Link (non-interactive) | `makers link --name <project> -t <token>` |
| Deploy | `makers deploy --platform <platform>` |
| Deploy new project | `makers deploy --platform <platform> -n <name>` |
| Deploy preview | `makers deploy --platform <platform> -e preview` |
| Deploy with token | `makers deploy --platform <platform> -t <token>` |
| Deploy (JSON, Agent/CI) | `makers deploy --platform <platform> -n <name> -t <token> --json` |
| Deploy anonymously (no login) | `makers deploy --platform <platform> --anonymous --json` |
| Deploy anonymously to a site | `makers deploy --platform <platform> --anonymous --site china\|global --json` |
| Claim an anonymous project | `makers claim --sid <anonymous-token> --json` |

## Makers Commands (Agent Projects)

For projects with `agents/` directory (AI Agent endpoints). `makers` commands auto-handle agent runtime build.

| Action | Command |
|--------|---------|
| Makers dev (interactive) | `makers dev` |
| Makers dev (non-interactive) | `makers dev --name <project> --skip-env-sync -t <token>` |
| Makers dev (custom port) | `makers dev --port 3000` |
| Makers link | `makers link --name <project> -t <token>` |
| Makers deploy | `makers deploy --platform <platform> -n <name> -t <token>` |
| Makers deploy (JSON) | `makers deploy --platform <platform> -n <name> -t <token> --json` |
| Makers deploy (preview) | `makers deploy --platform <platform> -n <name> -t <token> --json -e preview` |
| Makers env pull | `makers env pull -t <token>` |
| Makers env set | `makers env set <KEY> <VALUE>` |

## Non-Interactive Flags

| Flag | Applies to | Purpose |
|------|-----------|---------|
| `--name <project>` / `-n` | dev, link, deploy | Skip interactive project selection |
| `--skip-env-sync` | dev | Skip "sync env vars?" prompt |
| `-t <token>` | dev, link, deploy, env | Token auth (skip browser login). An international-site token works only where a login has saved the site — see the token note in makers-cli |
| `--json` | deploy, dev, link, env, build, project, deployment, db | Machine-readable output. Most commands print one JSON line on stdout with logs on stderr. Exceptions: anonymous `deploy --json` prints build logs on stdout first (take the last line); `dev --json` prints its `{"status":"ready",…}` line between log lines |
| `--platform <platform>` | deploy only | Deployment attribution; replace with the confirmed host label from [deployment environment setup](makers-deploy.md#environment-setup). Explicit value overrides `PAGES_SOURCE`; verify CLI help exposes it. |
| `--port <number>` | dev | Custom frontend port |
| `-e preview\|production` | deploy | Target environment |
| `--anonymous` | deploy | Deploy without login; ignored when already authenticated. No `-a` short form (taken by `--area`) |
| `--site china\|global` | deploy (with `--anonymous`), login | Target API site; auto-detected by IP when omitted |
| `--sid <token>` | claim | Anonymous identity token; optional when `.edgeone/anonymous.json` exists. **Not** the same as `-t` |

**Credential precedence** is resolved by CLI: explicit argument / environment, project-local auth, then global login. Directory association may select its owning workspace for project operations. The flag examples describe syntax only, not permission to expose tokens in chat or command logs; prefer secure environment injection and preserve existing sources unless the user authorizes a change.

## Anonymous Deploy

For login-free deployment and the claim flow, see [anonymous-deploy.md](makers-deploy-anonymous-deploy.md).
