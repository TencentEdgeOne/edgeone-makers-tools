---
name: edgeone-makers-setup
description: >-
  First-time connection of a coding agent to EdgeOne Makers. Use when the user asks
  to connect or set up EdgeOne Makers, to install or configure the EdgeOne Makers
  MCP server, or asks why MCP tools are missing after an install. Also read it when
  a platform action is needed and it is unclear whether MCP or the CLI is usable in
  the current session. Covers the state check, the install paths, the session before
  MCP tools appear, and verification. Login and workspace selection live in
  makers-cli; per-environment rules live in makers-env-adaption.
metadata:
  author: edgeone
  version: "1.0.0"
---

# EdgeOne Makers Setup

Connect an agent to EdgeOne Makers once; later sessions only need the backend probe at the top of the router.

- [Iron rules](#iron-rules)
- [What can be present](#what-can-be-present)
- [Check the current state](#check-the-current-state)
- [Decision tree](#decision-tree)
- [MCP is usable in this session](#mcp-is-usable-in-this-session)
- [MCP is not usable in this session](#mcp-is-not-usable-in-this-session)
- [Verify](#verify)
- [Troubleshooting](#troubleshooting)

## Iron rules

1. **Never stall on a restart.** An MCP server that was just installed loads only in a new session. Configure it for the next session, then finish the user's task now on the CLI. Do not restart, reload or re-probe in a loop.
2. **One identity and target per flow.** MCP authorization and CLI login are separate states and may belong to different accounts. Establish the identity and target once at the start; when MCP and the CLI share a flow, confirm both act on the same account and project before the first write, or one task can land on two targets.
3. **Prefer an installer to hand-written MCP config.** Use the plugin, then a Skills-only install, and write MCP JSON by hand only when the host supports neither.
4. **One path per host.** Do not stack the plugin, a hand-written MCP entry and a host connector for the same server.
5. **No secrets in MCP config or in chat.** Keep tokens out of `mcp.json`; ask the user to complete authorization in the browser. Never print a token value.

## What can be present

| Piece | Where it comes from | Needs a new session |
|---|---|---|
| Skills | The plugin, or the Skills install command documented in the repository README | No — read from disk on demand |
| MCP | The plugin's `mcp.json` (`edgeone-makers`, a stdio server run through `@edgeone/makers-mcp`), a host connector, or a remote endpoint the platform provided | Yes |
| CLI | A global install with the user's consent; version floor and capability checks are in [makers-cli](../makers-cli/SKILL.md) | No |

## Check the current state

Run these checks before changing anything. They are silent: speak only when a result changes what happens next.

| Question | How | Reading |
|---|---|---|
| MCP usable now? | Look for EdgeOne Makers MCP tools in this session's tool list — `account_info`, `edgeone_workspace`, `deploy_folder`; if the host exposes tools lazily, search by those names | Found → usable; not found → not usable in this session |
| CLI usable? | `edgeone -v`, then `edgeone whoami --json` | `authenticated: true` → usable; `false` → installed, not logged in; command missing → not installed |
| Already configured? | `mcp.json` or `.mcp.json` in the project or repository root, the host's MCP/plugin list, `.edgeone/project.json` | Present → do not install a second copy |

A login failure of the CLI is not proof that MCP is missing, and a configured MCP entry is not proof that it is loaded.

## Decision tree

```
Are EdgeOne Makers MCP tools available in this session?
├── Yes, and `account_info` succeeds → MCP path (use the CLI only for actions without an equivalent tool)
├── Yes, but calls fail after one verify attempt → CLI path; report the error; do not reinstall
└── No
    ├── Nothing configured → offer three paths: the plugin (Skills + MCP), Skills only with MCP configured separately, or the CLI alone for now; install the chosen one, then CLI path this session
    └── Configured (installed or connected earlier) → expected in the first session: CLI path this session
After the user starts a new session → probe again and use the MCP path when it works
```

## MCP is usable in this session

- Use MCP tools for the actions they cover, and the native CLI for actions without an equivalent tool.
- MCP tools do not inherit CLI flags. Pass only parameters the tool documents; follow [deployment platform attribution](../makers-cli/SKILL.md#deployment-platform-attribution) and do not invent an attribution field.
- A connector's completed login is not permission to use its selected workspace: when a workspace choice is required, ask the user, following the [login and workspace flow](../makers-cli/SKILL.md).

## MCP is not usable in this session

| Situation | Do | Do not |
|---|---|---|
| Nothing is configured | Offer three paths — the plugin, Skills only with MCP configured separately, or the CLI alone for now — and install the one the user chooses, the way the host supports: on a host with a plugin installer, install the plugin (this repository is one: root `plugin.json` plus `mcp.json`, so Skills and MCP arrive together); otherwise install Skills with the command documented in the repository README and configure MCP separately; then continue on the CLI. When the host restricts installs, direct the user to the official setup documentation instead of installing through the agent | Installing without consent |
| Installed or connected earlier, tools not visible | Expected. Tell the user once that MCP is configured and loads in the next session, then finish the task on the CLI | Restarting, reloading or re-probing repeatedly |
| Tools visible, calls fail | Verify once, keep the concrete error code or message, continue on the CLI if it is usable | Reinstalling, editing the config or guessing a fix |

End the setup with one sentence in the user's language, for example: "MCP is set up for your next session; this session uses the CLI." Then suggest the most relevant next step for the project.

## Verify

| Check | MCP | CLI |
|---|---|---|
| Identity and target | `account_info` for the project directory | `edgeone whoami --json` |
| Directory association | Returned with `account_info` | Read `.edgeone/project.json` |
| Skills | Router readable at `skills/edgeone-makers-tools/SKILL.md` | Same |

## Troubleshooting

| Symptom | Meaning | Action |
|---|---|---|
| MCP tools missing right after an install | Not wired into this session | Expected; use the CLI now, load MCP in the next session |
| MCP call asks for authentication or a workspace | Credential or target state | Follow the [makers-cli flow](../makers-cli/SKILL.md); do not reinstall |
| An installer fails with `git` not found or a clone failure | Repo-based installs clone | Read the error before retrying; use the host's marketplace or a built-in plugin |
| Two MCP entries for the same server | Plugin and manual config stacked | Keep one path; remove the duplicate with the user's consent |
| CLI below the version floor or a required release unavailable | CLI baseline | Follow [makers-cli](../makers-cli/SKILL.md); do not fall back to older commands |

Deployment itself is [makers-deploy](../makers-deploy/SKILL.md). Sandbox and IDE-specific behavior is [makers-env-adaption](../makers-env-adaption/SKILL.md).
