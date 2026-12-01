---
name: "edgeone-makers-deploy"
description: "Use when deploying or redeploying projects to EdgeOne Makers with a verified account."
---

# Deploy to EdgeOne Makers

Require a verified signed-in account before publishing or uploading to EdgeOne, through CLI or MCP. An access, edit or delete token is not a publisher account. If authentication is unavailable, stop cloud publishing; local development may continue. Preserve the confirmed project and workspace, and obtain consent before persisting credentials or changing targets.

Only publish when the user explicitly requests deployment. If no platform was named, confirm EdgeOne Makers first. Do not treat a demo, local preview or missing account as deployment permission. This distribution does not support publishing first and signing in later.

## Environment Setup

Set `PAGES_SOURCE=skills` before CLI operations. Every deploy requires `--platform <platform>`; replace the placeholder using [platform attribution](../makers-cli/SKILL.md#deployment-platform-attribution). Use `skill-claude` only for confirmed Claude Code, otherwise use the documented host label or `skill-unknown`. MCP attribution follows its own documented schema; never invent a parameter.

## Step 1: Gather Project State

This Claude distribution uses preinstalled tools and dependencies only. Do not download, install, upgrade or run package-manager scaffolding through this plugin. If a prerequisite is missing, stop that operation and direct the user to the tool's official setup documentation; for EdgeOne CLI see [the published CLI documentation](https://www.npmjs.com/package/edgeone#readme). Reading guidance and writing source files remain available.

Require CLI ≥ `1.7.7` and verify the invoked binary's capabilities with [makers-cli](../makers-cli/SKILL.md#install), including `--platform` in deploy help. Run checks separately in the actual project directory:

```bash
PAGES_SOURCE=skills edgeone -v
PAGES_SOURCE=skills edgeone whoami --json
```

Read `.edgeone/project.json` as project metadata, not credential files. `edgeone.json` is application configuration, not a project association. A link file or successful login alone does not verify project ownership.

## Step 2: Choose a Deploy Method

| State | Action |
|---|---|
| Verified account and owning project/workspace | Deploy to the existing association |
| Verified account, unbound directory | Confirm workspace/name and whether to link existing or create new |
| Explicit `authenticated: false` | Complete account login before publishing |
| `authenticated: null`, failed ownership lookup or pending selection | Stop business operations; verify or obtain the missing choice without changing targets |

### Login

Follow [makers-cli](../makers-cli/SKILL.md#login-workspace-switching-and-project-targets) for account authentication, workspace selection and safe project linking. Prompt the user before browser authentication. `waiting`, `selection_required` and exit 0 alone are not final success; retain the original pending operation and verify effective identity before deploying.

Browserless CI needs securely provisioned credentials for a verified account and workspace. Token presence alone is not enough. Do not extract private caches, create another token file or expose credentials. Local credential persistence, new project creation and env-file overwrite require the corresponding user consent.

Global workspace selection does not migrate a linked directory. Confirm an explicitly requested target change and verify the new association before deployment; never delete the association or copy the project elsewhere to bypass it.

### Deploy

Existing verified association:

```bash
PAGES_SOURCE=skills edgeone makers deploy --platform <platform> --json
```

New project, only after workspace/name and creation consent:

```bash
PAGES_SOURCE=skills edgeone makers deploy --platform <platform> -n <project-name> --json
```

If the user requests the preview environment, add `-e preview`; do not change the default environment otherwise. Existing projects omit replacement names. The CLI builds and uploads the output, including Agent projects; check [framework adapters](../makers-frameworks/SKILL.md) before deploying.

MCP is optional. An equivalent deployment tool must satisfy the same account, workspace and project checks; do not assume a connector's selected workspace is user-authorized.

## Output

Wait for the original operation's final result. Parse the last stdout JSON result and retain the real exit status; progress or a returned URL alone is not deployment success.

Return the actual `url` with its entire query string, including `eo_token` and `eo_time` when present. Never truncate access parameters or replace them with placeholders. Report the outcome in the user's language; use preview tools only when available and appropriate. Do not expose credential contents or raw headers.

## Troubleshooting

Report the concrete error. An unknown identity is not proof of missing login, a failed query is not proof of project absence, and paused output is not proof of a hang.

If an authentication or deployment operation is interrupted, verify its original status before retrying: remote completion may precede local persistence failure. Do not replay consumed authentication results, create replacement projects, switch targets, delete data or bypass host permissions to recover. Respect cancellation.

See [CLI retry boundaries](../makers-cli/SKILL.md#retry-and-approval-boundaries), [command reference](references/command-reference.md), and [environment guidance](../makers-env-adaption/SKILL.md). All publishing paths remain account-authenticated.
