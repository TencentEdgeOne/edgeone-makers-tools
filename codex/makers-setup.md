---
name: edgeone-makers-setup
description: >-
  Setting up EdgeOne Makers in a coding agent: installing and verifying the EdgeOne CLI, the
  PAGES_SOURCE environment variable, and the optional Makers MCP server. Use when the user
  asks to connect or set up EdgeOne Makers, before the first CLI command, and when a task
  needs something the CLI cannot do. Login and workspace selection live in makers-cli.
metadata:
  author: edgeone
  version: "1.0.0"
---

# EdgeOne Makers Setup

The CLI is the default way to work with EdgeOne Makers; MCP is optional. Do the CLI steps below once per machine, before the first `edgeone` command.

## Install the CLI

Requires Node.js and npm.

```bash
npm install -g edgeone@1.7.7
edgeone -v
```

Every Skill requires CLI `>= 1.7.7` for every command — dev, build, login, link, env, deploy and claim. Writing code or reading these guides does not require installing it.

If `1.7.7` is not yet available from the user's registry, stop and explain; do not repeatedly install, silently continue with an older CLI, switch registries without consent, or assume a local development build is publicly released.

## Verify capabilities

Version alone is not proof of the invoked package's capabilities: check the actual CLI on PATH.

| Command | `--help` must expose |
|---|---|
| `edgeone login` | `--interaction`, `--workspace`, `--session` |
| `edgeone makers link` | `--mode`, `link_existing`, `create_upload`, `--skip-env-sync`, `--expected-workspace`, `--json` |
| `edgeone whoami` | `--json` |
| `edgeone makers deploy` | `--platform` |

Missing capabilities after a version match mean checking the installed package and path, not an older CLI, guessed flags or private credential files. An arbitrary exit 1 is never proof of missing login.

## Set the environment variable

Before any `edgeone` command, set:

```bash
export PAGES_SOURCE=skills
```

Or inline: `PAGES_SOURCE=skills edgeone makers dev`. It marks the command as triggered from a Skill. Deployment attribution is the separate `--platform` flag ([makers-cli](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md#deployment-platform-attribution)); do not change this value to a platform label.

## Next

Deployment is in [makers-deploy](../skills/edgeone-makers-tools/references/makers-deploy/SKILL.md): it first asks for a login deploy or a login-free deploy; the login deploy path then follows the login and workspace flow in [makers-cli](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md).

## MCP (optional)

Use MCP only when this Skill and the CLI cannot do what the user asks, or when the user asks for it. Do not check for it before each task, and do not bring it up on your own after finishing a task.

When it is needed:

1. Look for EdgeOne Makers MCP tools in this session's tool list — any of `list_workspaces`, `list_projects`, `create_project`, `deploy`, `account_info`, `whoami`, `deploy_folder`. The server is named `makers`, `edgeone-makers`, or similar, and tool names differ between versions; if the host lists tools lazily, search by those names.
2. If the tools are there, use them for that action. If a call fails, try once more, report the error, and continue on the CLI where it can.
3. If they are not there, say what is missing and ask whether to set up MCP. If the user declines, stop there.

If MCP and the CLI are both used in one task, keep them on the same account and project.

The remote MCP provides `list_workspaces`, `list_projects`, `create_project`, `deploy`, `prepare_upload`, `complete_upload`, `list_deployments`, `get_deployment_log`, `rollback_deployment`, `list_env_vars`, `set_env_vars`, and `delete_env_vars`.

### Setting up MCP

1. Check whether it is already configured: `mcp.json` or `.mcp.json` in the project or repository root, or the host's MCP and plugin list. If it is, say once that it will be available in the next session and stop.
2. Confirm which site the project is on — accounts are not shared between the international site and the China site — and add the remote MCP to the host's MCP configuration.

   International site:

   ```json
   { "mcpServers": { "edgeone-makers": { "url": "https://makers-mcp.edgeone.ai" } } }
   ```

   China site:

   ```json
   { "mcpServers": { "edgeone-makers": { "url": "https://makers-mcp.edgeone.link" } } }
   ```

3. Tell the user: "MCP is set up. Start a new session; it will open a browser where you sign in and choose the workspace to authorize."

An MCP server added now loads in the next session, not in this one. Keep one Makers MCP entry per host. Never put a token into the MCP configuration; authorization happens in the browser. A local alternative is described in the [official MCP documentation](https://pages.edgeone.ai/document/mcp).

Deployment is [makers-deploy](../skills/edgeone-makers-tools/references/makers-deploy/SKILL.md). Sandbox and IDE-specific behavior is [makers-env-adaption](../skills/edgeone-makers-tools/references/makers-env-adaption/SKILL.md).
