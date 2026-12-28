---
name: edgeone-makers-deployment-policy
description: >-
  Customer deployment policy for this EdgeOne Makers environment. It overrides the
  routing table of the top-level Skill for every EdgeOne task: Edge Functions, platform
  middleware and KV are unavailable and are replaced by Cloud Functions, PostgreSQL or
  Blob; every credentialed action starts with a login-state check and SSO login; a
  deployment targets the workspace named in the prompt (intranet or internet); SSO
  access on a project is switched through CLI commands. Read it before the first
  EdgeOne action of a session in this environment.
metadata:
  author: edgeone
  version: "0.1.0"
---

# Customer Deployment Policy

**This policy overrides the routing table of the top-level Skill and any capability guide that conflicts with it.** Read it once per session before the first EdgeOne action. Then read only the capability guide that the relevant section points to.

## Site configuration

| Item | Value |
|---|---|
| Login site | `sso` |
| Intranet workspace | `<INTRANET_WORKSPACE_NAME>` |
| Internet workspace | `<INTERNET_WORKSPACE_NAME>` |
| SSO access: read the current state | `<SSO_ACCESS_STATUS_CMD>` |
| SSO access: enable | `<SSO_ACCESS_ENABLE_CMD>` |
| SSO access: disable | `<SSO_ACCESS_DISABLE_CMD>` |

An SSO login authorizes both workspaces. A deployment belongs to exactly one of them.

If a placeholder from this table is still present when an action needs it, stop and report that the value is not configured. Do not invent a workspace name or a command.

## 1. Capability boundary

| Not available in this environment | Use instead | Read |
|---|---|---|
| Edge Functions (`edge-functions/**`, V8 runtime) | Cloud Functions (Node.js / Go / Python) | [makers-cloud-functions](../skills/edgeone-makers-tools/references/makers-cloud-functions/SKILL.md) |
| Platform middleware (`middleware.js` / `middleware.ts` in the project root) | Request handling inside a Cloud Function; framework projects use the framework's own middleware | [makers-cloud-functions](../skills/edgeone-makers-tools/references/makers-cloud-functions/SKILL.md), [makers-frameworks](../skills/edgeone-makers-tools/references/makers-frameworks/SKILL.md) |
| KV (it runs only in Edge Functions) | PostgreSQL for structured data, Blob for files | [makers-database](../skills/edgeone-makers-tools/references/makers-database/SKILL.md), [makers-storage](../skills/edgeone-makers-tools/references/makers-storage/SKILL.md) |

- Do not open `references/makers-edge-functions/SKILL.md` or `references/makers-middleware/SKILL.md`, even when the routing table, a recipe, a migration guide or a storage guide points there. Apply the table above instead.
- Auth checks, redirects, rewrites and header injection that a guide implements as middleware or as an Edge Function go into the Cloud Function that handles the request.
- Blob stays available in Cloud Functions.
- A Cloud Function runs only for requests routed to it. It cannot intercept requests for static assets the way edge middleware does. When a requirement depends on that (for example an auth guard in front of a static site), stop and explain the limit. Do not build a partial substitute.
- Before finishing a code task, confirm that the project has no `edge-functions/` directory and no `middleware.js` or `middleware.ts` in its root.

## 2. Login state and SSO login

Run these steps before the first action of a session that needs credentials: deploy, link, env or workspace operations.

1. Run `PAGES_SOURCE=skills makers whoami --json` and read `authenticated`: `true`, `false` or `null`.
2. `false`: tell the user that a login link is opening, then run `PAGES_SOURCE=skills makers login --site sso --interaction agent`. The site is fixed for this environment; do not ask which site to use.
3. `null`: stop and report that the login state could not be verified. Do not start a login automatically.
4. `true`, or after a successful login: run `PAGES_SOURCE=skills makers workspace list --json`. Confirm that both the intranet workspace and the internet workspace are listed as `usable`. If either is missing or not usable, stop and report it. Do not switch account, run `login --workspace`, or continue with one workspace only.
5. If the login returns `selection_required`, show the workspace names returned by the CLI and let the user choose. The deployment target is chosen again for each task in section 3.

Keep credential files, tokens, `sessionId` and workspace IDs out of your reply. The full login, switching and target rules are in [makers-cli](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md); this section only fixes the login site and adds the two-workspace check.

## 3. Deploy to the intranet or the internet workspace

A deployment target is a workspace.

| The user says | Target |
|---|---|
| 内网, 内部, 办公网, intranet, internal | Intranet workspace |
| 公网, 外网, 对外, public, internet | Internet workspace |
| Neither, or both | Ask once and name the two workspaces. Do not default to either. |

1. Complete section 2.
2. Take the target's workspace ID from the latest `makers workspace list --json` output. Never guess an ID from a name or from the order in the list.
3. Read `.edgeone/project.json` to find the directory's current association.
   - No association: confirm the project name and the target workspace with the user, then deploy with `-n <project-name>`.
   - Association owned by the target workspace: redeploy without `-n`.
   - Association owned by the other workspace: this is a target change. Stop and explain it. Continue only after the user confirms, using the link flow in [makers-cli](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md). Never delete or edit `project.json`.
4. Run `PAGES_SOURCE=skills makers workspace use <workspaceId> --json`, then verify that the effective workspace in the project directory is the target. If it is not, follow the credential-source rules in [makers-cli](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md). Do not re-link the project to work around it.
5. Deploy as described in [makers-deploy](../skills/edgeone-makers-tools/references/makers-deploy/SKILL.md): `PAGES_SOURCE=skills makers deploy --platform <label> --json`. Use the host label from the platform attribution rules in [makers-cli](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md).
6. Report the target workspace and the complete deployment URL, including `?eo_token=…&eo_time=…`.

Login-free deployment and claiming are not used in this environment. If the CLI reports that the account is unauthenticated, return to section 2.

## 4. Enable or disable SSO access on a project

SSO access is a per-project access switch that CLI commands control. It is separate from two things that look similar:

- `?eo_token=…&eo_time=…` on a deployment URL is the signed preview link. It does not change who can access the project.
- A redirect to the DingTalk SSO page when a deployment URL is opened without its token is the preview gateway's check. It is not the project's SSO access switch.

Change SSO access only when the user explicitly asks to enable or disable it. Deploying, switching workspace and logging in never change it.

1. Identify the project: the one associated with the current directory, or the one the user names.
2. Read the current state with `<SSO_ACCESS_STATUS_CMD>`.
3. If the current state already matches the request, report that and stop.
4. Otherwise tell the user which project changes and to which state, then run `<SSO_ACCESS_ENABLE_CMD>` or `<SSO_ACCESS_DISABLE_CMD>`. Disabling SSO access on a project in the internet workspace makes the project reachable without SSO; confirm this with the user before running the command.
5. Read the state again with `<SSO_ACCESS_STATUS_CMD>` and confirm that it matches the request. Report the state you read, not the exit code of the change command.
6. If a command fails or the state cannot be read, keep its error code and message, report them and stop. Do not change other settings, repeat the command, or edit project files to work around the failure.

## Before finishing

- [ ] No Edge Function, platform middleware or KV usage was added; replacements follow section 1.
- [ ] The login state was checked with `whoami --json`, and both workspaces were confirmed.
- [ ] The deployment went to the workspace the user named, and an existing project was not moved without confirmation.
- [ ] SSO access changed only on an explicit request, and the new state was read back.
- [ ] The reply is in the user's language and shows the complete deployment URL.
