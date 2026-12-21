---
name: edgeone-makers-setup
description: >-
  Setting up EdgeOne Makers in a coding agent: choosing Makers MCP or the CLI, installing and
  verifying the `makers` CLI (`@edgeone/makers`), the PAGES_SOURCE environment variable, and the optional Makers
  MCP server. Use at the start of every EdgeOne Makers session, when the user asks to connect
  or set up EdgeOne Makers, and when a task needs something the CLI cannot do. Login and
  workspace selection live in makers-cli.
metadata:
  author: edgeone
  version: "1.0.0"
---

# EdgeOne Makers Setup

Read this before any EdgeOne action in a session. One look decides how the session works; do not check again afterwards.

| What the session shows | Then |
|---|---|
| Makers MCP tools are in the tool list (`list_workspaces`, `list_projects`, `create_project`, `deploy`, `account_info`, `whoami`, `deploy_folder`; the server is named `makers`, `edgeone-makers` or similar) | Use MCP for what it covers. Install the CLI only when a task needs more (`dev`, `build`, `link`, `env`, `db`). |
| No tools, but the host's MCP configuration (project or user level, including plugins) has a Makers MCP entry that is disabled | Tell the user it exists and suggest enabling it: it loads in the next session and replaces most CLI work. Until then, and if they decline, use the CLI. |
| Neither | Use the CLI. Do not bring up MCP unless the task needs something the CLI cannot do or the user asks. |

The CLI is the default way to work with EdgeOne Makers. Do the CLI steps below once per machine, before the first `makers` command.

## Install the CLI

Requires Node.js and npm.

```bash
npm install -g @edgeone/makers@1.0.2
makers -v
```

Every Skill requires CLI `>= 1.0.2` for every command — dev, build, login, link, env, deploy and claim. Writing code or reading these guides does not require installing it.

If `1.0.2` is not yet available from the user's registry, stop and explain; do not repeatedly install, silently continue with an older CLI, switch registries without consent, or assume a local development build is publicly released.

## Verify capabilities

Version alone is not proof of the invoked package's capabilities: check the actual CLI on PATH.

| Command | `--help` must expose |
|---|---|
| `makers login` | `--interaction`, `--session` (`--workspace` is listed under the global options) |
| `makers link` | `--mode`, `link_existing`, `create_upload`, `--skip-env-sync`, `--expected-workspace`, `--json` |
| `makers whoami` | `--json` |
| `makers deploy` | `--platform` |
| `makers db` | `create`, `sql`, `bind` |

Missing capabilities after a version match mean checking the installed package and path, not an older CLI, guessed flags or private credential files. An arbitrary exit 1 is never proof of missing login.

## Set the environment variable

Before any `makers` command, set:

```bash
export PAGES_SOURCE=skills
```

Or inline: `PAGES_SOURCE=skills makers dev`. It marks the command as triggered from a Skill. Deployment attribution is the separate `--platform` flag ([makers-cli](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md#deployment-platform-attribution)); do not change this value to a platform label.

## Next

Deployment is in [makers-deploy](../skills/edgeone-makers-tools/references/makers-deploy/SKILL.md): it first asks for a login deploy or a login-free deploy; the login deploy path then follows the login and workspace flow in [makers-cli](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md).

## MCP (optional)

When MCP is not set up, mention it only when the task needs something this Skill and the CLI cannot do, or when the user asks for it. In that case, say what is missing and ask whether to set up MCP; if the user declines, stop there. Once MCP is in use, if a call fails, try once more, report the error, and continue on the CLI where it can. Do not bring up MCP on your own after finishing a task.

If MCP and the CLI are both used in one task, keep them on the same account and project.

The remote MCP provides `list_workspaces`, `list_projects`, `create_project`, `deploy`, `prepare_upload`, `complete_upload`, `list_deployments`, `get_deployment_log`, `rollback_deployment`, `list_env_vars`, `set_env_vars`, and `delete_env_vars`.

### Setting up MCP

1. Check whether it is already configured: `mcp.json` or `.mcp.json` in the project or repository root, or the host's MCP and plugin list. If it is, say once that it will be available in the next session (suggest enabling it first when it is disabled) and stop.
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

Sandbox and IDE-specific behavior is [makers-env-adaption](../skills/edgeone-makers-tools/references/makers-env-adaption/SKILL.md).
