---
name: edgeone-makers-deploy
description: >-
  This skill deploys frontend and full-stack projects to EdgeOne Makers (Tencent EdgeOne).
  Trigger this skill whenever deployment is part of the task — whether as the primary intent
  or a secondary step. Examples: "deploy my app", "publish this site", "push this live",
  "create a preview deployment", "deploy to EdgeOne", "ship to production",
  "go live", "release", "publish a new version", "redeploy",
  "上线", "发布", "发一版", "重新部署",
  "搭建并部署", "开发并上线", "build and deploy", "create and deploy".
  Also trigger for login-free deployment and project claiming:
  "deploy without login", "no account yet", "anonymous deploy",
  "claim project", "claim my deployment",
  "免登录部署", "匿名部署", "还没有账号", "认领项目".
  ⚠️ Also trigger when any agent is about to execute `makers deploy` or `makers deploy`
  commands — the skill contains critical rules for parsing deploy output and presenting access URLs.
  Do NOT trigger for post-deployment runtime errors (e.g. CORS issues, 500 errors after deploy —
  use makers-env-adaption / makers-recipes for troubleshooting).
pathPatterns:
  - "*.sh"
  - .github/workflows/**
validate:
  - pattern: "whoami[^\\n]*\\s-t\\s"
    message: "makers whoami does not accept -t. Use safely injected environment credentials and whoami --json: true = authenticated, false = unauthed, null = verification failed; exit 1 alone is not enough."
metadata:
  author: edgeone
  version: "2.14.0"
---

# EdgeOne Makers Deployment Skill

Deploy any project to **EdgeOne Makers**.

> **Start with [makers-setup](../skills/edgeone-makers-tools/references/makers-setup/SKILL.md)** before the first EdgeOne action: it decides whether this deployment goes through Makers MCP or the CLI, and how to install the CLI (floor `1.0.2`) when needed.

## ⛔ Critical Rules (never skip)

1. **CLI version ≥ `1.0.2` for every CLI execution flow**, including authenticated and anonymous deployment / claim. Upgrade lower versions before commands, and verify the installed binary's capabilities via makers-setup. If the planned public release is not yet available, stop and report that instead of repeatedly installing or using old-version login/token fallbacks. Writing code alone does not require CLI installation.
2. **Never truncate the deploy URL — this applies to EVERY mention** — `EDGEONE_DEPLOY_URL` includes query parameters (`?eo_token=...&eo_time=...`) required for access. Without them the page returns 401. Always output the **complete** URL with full query string. This rule applies to: the primary display, summary tables, footnotes, comparisons, code blocks, `present_files` calls — **every single occurrence** of the URL in your reply. Truncation is any removal of the `?` and everything after it.

   ❌ WRONG (truncated — will 401):
   ```
   https://my-app-w9t0lxe8.edgeone.cool
   ```

   ✅ CORRECT (full URL):
   ```
   https://my-app-w9t0lxe8.edgeone.cool?eo_token=abc123&eo_time=1234567890
   ```

   **Self-check after writing your reply**: scan for every instance of the `.edgeone.cool` domain. Does each one include `?eo_token=`? If any doesn't, fix it NOW — the user will get a 401.
3a. **Prefer `--json` when running non-interactively** — in Agent/CI/headless contexts, always pass `--json` to `deploy` so the result is a single machine-readable line; no need to scrape colored/`\r`-animated stdout. See **Parse Deploy Output**.
3b. **Use the shared authentication flow** in [makers-cli](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md). After verifying CLI ≥ 1.0.2 and JSON capability, check `whoami --json`: true = authenticated, false = explicitly unauthed, null = verification failed. Missing JSON capability means checking the actual package/path, not falling back to an older CLI; exit 1 alone does not prove missing login. Do not inspect private credential caches or write a separate token file. Login, workspace switching, account switching and changing the directory target are different actions.
5. **Standalone uses agent interaction, not auto.** Complete browser authentication and the user's workspace choice using the shared CLI flow; only pin `--site` when the user specified it. Do not guess a workspace from plan/name/order.
6. **Keep independent usage supported.** MCP is an optional equivalent path, not a required dependency. Desktop browser login is available where the host supports it; browserless CI keeps using securely provisioned environment credentials. Never force an expert team or a browser in unattended CI.
7. **Credentials remain CLI-managed.** Do not extract cached tokens or offer a new token file. Persistent local login is an explicit user choice, not an automatic fallback for switching failure.
8. **Before a browser popup, briefly ask the user to complete login.** Waiting output or elapsed time alone does not prove failure; retain the callback listener and original pending result. Do not start another authentication just because a tool call returned choices.
9. **On failure, preserve its concrete cause and stop unsafe retries.** Use structured errorCode/message, summarize safely in the user's language, and do not print raw headers or credential paths. Do not guess hidden prompts, switch dev/deploy to bypass errors, or replay possibly consumed authentication after an approval-triggered re-run; follow the shared retry boundary.
10. **Write every user-facing message in the user's own language** — **all** prose, blockquotes, and prompts in this skill are written in English purely to specify *meaning*; none of it is a string to paste. If the user writes to you in Chinese, speak Chinese — the login explanation, the site choice, the token question, the deploy result, all of it. Likewise for any other language. Emitting this skill's English strings into a non-English conversation is a bug. Only literal CLI commands, flags, env var names, and JSON field names stay verbatim. ⚠️ Where this skill gives a **fixed template** (Steps 2 and 4 of Anonymous Deploy), translating it is required but rewriting or extending it is not allowed — match it line for line.

**Rules 11-14 apply to the anonymous deploy / claim flow only:**

11. **The claim command's parameter is `--sid`, NOT `--token`** — `makers claim --sid <anonymous-token>`. The `-t` / `--token` flag on `claim` is the **account API token**, an entirely different credential. Passing the anonymous token to `-t` fails. Product documentation showing `claim --token <anonymous-token>` is wrong; trust this rule.
12. **Present the anonymous deploy result with the fixed template in Step 4** — it is a template, not an example: reproduce it exactly, substituting only the URL and the claim link. Never show the raw `expiresAt` timestamp, never state a different duration, and never add lines to it. 60 minutes is the product's stated claim window and the conservative instruction, so that is what the template says even though the token's observed lifetime can be longer. It frames the *link* as expiring, not the project as being deleted.
13. **The claim link you present must come from `makers login --claim`, never the bare `claimUrl`** — after an anonymous deploy, get the user's consent (the listener persists login credentials into the project once claiming completes), then run `makers login --claim --local --json` in the background and put the link it prints on stderr in the template. Only that link carries the login → claim → callback chain that lets the CLI learn the login state and auto-link the project; the bare `claimUrl` from deploy output claims without telling the CLI, so the user's next deploy would create a second anonymous project. Never print `claimCommand`, `makers claim --sid ...`, or any other command as the user's way to claim — in sandboxed IDEs like WorkBuddy the user has no terminal and literally cannot run it. `makers claim` is only a fallback for headless/CI environments, run by you, never displayed.
14. **Keep the claim pitch minimal — do not over-promise, and do not teach domains** — say only that signing in *keeps* the project. ❌ Never write "permanently yours", "no time limit or access restrictions", "unlimited", or anything implying the URL then works unconditionally forever: a claimed project may still need a custom domain, and mainland-China access can require ICP filing, so those claims are false. ❌ Also do not volunteer custom domains, ICP filing, DNS, or console navigation while the user is just deciding whether to claim — that front-loads complexity onto someone who only wanted a live URL. The claim page owns the follow-up flow. Answer such topics only when the user asks.

---

## Environment Setup

CLI installation, the `1.0.2` floor and `PAGES_SOURCE=skills` are in [makers-setup](../skills/edgeone-makers-tools/references/makers-setup/SKILL.md). Before deploying, replace `<platform>` with the literal label selected by [makers-cli platform attribution](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md#deployment-platform-attribution), such as `skill-workbuddy`, `skill-claude` for Claude Code, or `skill-unknown` when the host is unknown. Check `makers deploy --help` exposes `--platform` before deploying. Carry the same label on every deployment; never execute the placeholder literally.

---

## Deployment Flow

Run these checks first, then follow the decision table. **Run them silently** — do not narrate versions, login-state probes, or eligibility results to the user (e.g. never say "CLI 版本 x.x（支持匿名部署）" or "纯静态、无依赖、可直接发布"). Speak only when a check changes the outcome (needs upgrade, needs login).

```bash
# Check 0: Set environment variable (required before any edgeone command)
export PAGES_SOURCE=skills

# Check 1: Require CLI >= 1.0.2 before further operations
makers -v
# Stop if the required public release is unavailable; do not use an older CLI

# Check 2: Verify JSON status capability and actual credentials
makers whoami --json
# true = authenticated; false = unauthed; null = could not verify
# An exit 1 alone must not trigger another login

# NOTE: This auth gate is for `deploy` (account-bound upload to your EdgeOne
# account). For `makers dev` (local preview), login is ONLY required
# when the project uses Blob/credentialed backends — a pure-static dev needs
# no login. When Blob IS used, the chain is: Blob → must be linked → linking
# requires login, so login before linking/starting dev. See makers-storage /
# makers-env-adaption for the dev auth rule and the link chain.

# Check 3: Read only the project association, not credential files
cat .edgeone/project.json 2>/dev/null
```

### Decision Table

| CLI version | Login status | Action |
|-------------|-------------|--------|
| Not installed or < 1.0.2 | — | → **Install CLI**; if the required public package is unavailable, stop instead of continuing with an older version |
| `≥ 1.0.2` ✓ | Authenticated, owning project/target confirmed | → **Deploy**; keep existing directory association |
| `≥ 1.0.2` with verified capabilities | Pending selection or business confirmation | → Shared CLI flow: ask by names, continue original result or confirm via workspace use; no deploy yet |
| `≥ 1.0.2` | Identity verification error/unknown | Stop and explain the safe cause; do not automatically relogin or switch |
| `≥ 1.0.2` ✓ | Explicitly unauthed, no environment credentials | → **Anonymous Deploy** only when the user explicitly chooses it; otherwise agent browser login. Do not use login-free deployment to bypass an existing project's auth/target error |
| `≥ 1.0.2` ✓ | Securely provided environment credentials | Verify effective identity/target; use the same deployment flow without creating a token cache |

---

## Install CLI

If the CLI is missing or below `1.0.2`, install and verify it as described in [makers-setup](../skills/edgeone-makers-tools/references/makers-setup/SKILL.md#install-the-cli), then continue with the flow above.

---

## Login

Use [makers-cli](../skills/edgeone-makers-tools/references/makers-cli/SKILL.md) as the single login/workspace instruction source. It applies to independent Skill users without an expert team or MCP. Do not repeat an older site-only login procedure here.

1. Check effective identity without printing private files. If explicitly unauthed and a browser is available, say “请打开链接完成登录。” and run the agent login flow in the project directory. Pass `--site china` or `--site global` to match the project's site: without it the CLI opens the China site login page, and accounts are not shared between the two sites.
2. On `selection_required`, show available workspace names neutrally. Continue with the original returned parameters; waiting or exit 0 is not completion. If the account is already authenticated and the user wants another workspace, use `workspace use`, not another `login`. `switch` changes accounts, not workspaces.
3. When switching needs an uncached credential, let the supported workspace command drive target-specific browser authentication. Existing cached credentials may avoid it; never promise all spaces switch without login. Keep the pending listener alive and do not combine login, polling and resume into one automatically replayed shell script.
4. If a host approval re-runs an already partially executed command, inspect identity before another attempt. Follow the shared one-use-result recovery rules; do not disable file policy, replay consumed results, or imply that using a single shell fixes the CLI's persistence failure.
5. In browserless CI or explicit token use, accept credentials through the host's secure environment mechanism with the matching region, not chat echo or a command string. `whoami` has no `-t` option, but safely injected environment credentials can be verified before business operations. A token is scoped to its actual workspace, not interchangeable across targets.
6. Leave credential persistence to CLI. Do not read private caches, create `.edgeone/.token`, or automatically add `--local`; explicit local persistence can keep an old credential active after a global switch. Obtain consent to change the source when this happens, not to blindly delete it.

Authentication failure, unknown identity and unconfirmed business target are different states. Briefly tell the customer the action needed, keep internal IDs and commands out of normal conversation, and continue the original authorized task after verification without another “continue” prompt.

---

## Deploy

### Browser-authenticated deploy (Makers projects)

```bash
# Verified directory association exists in .edgeone/project.json
makers deploy --platform <platform> --json

# Unbound project, after confirming its name and target workspace
makers deploy --platform <platform> -n <project-name> --json
```

Confirm the meaningful name and workspace before creating a new project. `.edgeone/project.json` records the resulting association; `edgeone.json` only configures the application. Existing projects omit replacement names. Global selection changes alone never move the directory target. For an explicitly requested change, follow the shared safe link flow and verify the new association before deployment.

### Token-based deploy (Makers projects)

Use the same commands as browser-authenticated deployment with securely injected `EDGEONE_PAGES_API_TOKEN` and matching `EDGEONE_PAGES_API_REGION`. Verify the effective target; token presence alone is not authorization to choose a workspace or replace a directory association. CLI may reuse valid stored credentials internally, but the Skill must not extract those values or persist an extra token file. This remains supported for independent Skill / CI users without MCP or browser interaction.

### Deploy to preview environment

```bash
makers deploy --platform <platform> -e preview
```

### Non-interactive / Agent / CI deploy (recommended: `--json`)

When running inside an Agent, CI, or any non-TTY context, **add `--json`** so the final
result is emitted as a single machine-readable line — no scraping of colored stdout:

```bash
# Existing confirmed target
makers deploy --platform <platform> --json
# New project only after name/workspace confirmation
makers deploy --platform <platform> -n <project-name> --json
```

### Makers Agent Projects deploy

For projects with `agents/` directory (AI Agent projects), use `makers deploy` which auto-runs build:

```bash
# Linked Agent project; credentials remain CLI-managed or securely injected
makers deploy --platform <platform> --json
makers deploy --platform <platform> --json -e preview
```

Note: `makers deploy` automatically runs build before deploying — no separate `makers build` step needed.

### Build behavior

The CLI runs the configured build and uploads its output. When a framework needs a platform adapter or a non-default output directory, follow makers-frameworks first; local preview success does not prove the deployment contract is satisfied.

---

## Anonymous Deploy (no login required)

When explicitly unauthed and using no account credential, the user can choose login-free deployment and later claim the project. This Skill requires CLI `>= 1.0.2` for that flow too. If the baseline package is not available, stop; do not replace it with an older CLI, token flow or a different target.

A login-free deploy supports static assets and Edge Functions only. A project with anything that runs on SCF (Cloud Functions) — server-side functions, SSR or Agent endpoints — fails the login-free deploy outright; there is no partial success. Separately, the login-free build runs with an empty environment, so it provides no environment variables, AI-gateway credentials or storage bindings. Step 1 finds both kinds of dependency; they are handled differently: for the first, explain the failure to the user and deploy only on their explicit insistence; the second sends the user to login.

### Step 1: Capability check — run this FIRST

```bash
# Does the project have server-side code that runs on SCF?
ls cloud-functions/ 2>/dev/null
ls agents/ 2>/dev/null

# Does it use Blob storage? (checks source files and the dependency declaration)
grep -rEl "@edgeone/pages-blob" \
  --include="*.ts" --include="*.js" --include="*.mjs" --include="*.cjs" \
  --include="*.tsx" --include="*.jsx" --include="*.vue" --include="*.svelte" \
  . 2>/dev/null | head -1
grep -l '"@edgeone/pages-blob"' package.json 2>/dev/null
```

Any non-empty output of the two `ls` commands means the project has Cloud Functions or AI Agent endpoints. Non-empty output from either grep means the project uses Blob.

SSR has no directory to look for: decide it from the framework's server output, using the `serverOutput` facts in [makers-frameworks](../skills/edgeone-makers-tools/references/makers-frameworks/SKILL.md#machine-readable-profiles). Server rendering is the default for Next.js, Nuxt, React Router, SvelteKit, TanStack Start and Vike, and applies to Astro when `output` is `server`. A fully static build does not count (`output: 'export'`, `ssr: false`, full prerender, `nuxt generate`, Astro `output: 'static'`). NestJS is compiled to a Node Cloud Function, so it always counts.

| The project has | On a login-free deploy | What to do |
|-----------------|------------------------|------------|
| Cloud Functions (`cloud-functions/`), SSR, Agent endpoints (`agents/`) | **The deployment fails.** Nothing goes live, because these run on SCF and a login-free deploy cannot deploy them. Edge Functions alone do not cause this. | Explain this to the user before deploying and recommend login. Deploy login-free only when the user insists after hearing it. |
| Environment variables, AI-gateway credentials, Blob, KV | Deployed, but not working: the build has an empty environment, Blob reports `Missing: deployCredential`, a KV global is undefined. | Go to **Login** and say why. Deploy login-free only if the user still wants that after hearing why. |

A project can have both kinds. Explain both, once; the user's decision after that settles the path.

⛔ **All checks in this flow are silent — never narrate them to the user.** Do not report things like "CLI 版本 x.x（支持匿名部署）", "页面是纯静态、无 Blob/KV 依赖，可直接发布", or any other version/eligibility check result. These are internal reasoning; a non-technical user cannot act on them and should never see them. The only time you speak about a check is when it **changes the outcome** — a needed login (below), a needed upgrade, or server-side code that makes a login-free deploy fail. Passing checks produce no message at all.

#### Server-side code: explain that login-free deploy fails, follow the user's decision

Cloud Functions, SSR and Agent endpoints all run on SCF, and a login-free deploy cannot deploy them: the deployment fails, nothing goes live. Edge Functions are deployed normally.

When the project has any of them, tell the user plainly, in the user's language, before running the deploy command. Name what the project has, say that a login-free deployment of it will fail, and recommend logging in. Do not decide for the user: if they still want the login-free deploy, run it exactly as requested.

> This project has server-side features — Cloud Functions, page rendering on the server, or AI Agent endpoints. A login-free deployment cannot publish them, so the deployment will fail and the site will not go live. Logging in and deploying is the way to make it work. If you still want to try without login, tell me and I will run it.

- The user chooses login, or does not answer yet → go to **Login**, or wait. Do not run a login-free deploy that you already know will fail.
- The user insists on login-free → run Step 3 as requested. When it fails, report the failure in plain language, repeat that login is the way to make this project deploy, and do not retry the same deploy or change the project to force a pass.

#### Credentials and storage bindings: go to login

The login-free build has an empty environment: it skips remote env-var pull and AI-gateway credential injection, because both need authentication. A project that depends on either, on Blob, or on a KV namespace deploys successfully but breaks at runtime.

**KV checks are conditional.** Console-bound KV can be exposed through a user-named
global, so absence of a package import alone does not prove absence of KV. Inspect
source usage, binding/config metadata and existing user answers. Ask only when
storage evidence or an unresolved binding could affect the selected login-free
deployment path or required behavior. A project with no relevant storage signals
does not need a routine KV confirmation; do not invent a binding or claim it was
verified absent. This eligibility step does not apply to an already-confirmed
authenticated deployment. Reuse prior answers and group necessary choices with the
migration plan or initial deployment decision rather than asking after each step.
When a material ambiguity remains, ask:

> Does this project use KV storage?

If either Blob check hits, or the user says the project uses KV, **do not deploy anonymously.** Go to **Login** and tell the user why (note the user-facing wording: "without login", never "anonymous"):

> This project needs environment variables / AI gateway credentials or a storage binding, which a login-free deploy cannot provide. The site would load but those features would fail. Let's log in so it works properly.

Plain static sites and frontend-framework projects with no such dependency may proceed.

If the user acknowledges the limitation and still wants to publish without logging in, you may proceed — but state prominently in your result that AI and storage features will not work until the project is claimed and configured (again: phrase it as "login-free / 免登录", never "anonymous / 匿名").

### Step 2: Decide the path — login-free only on explicit user choice

**Mandatory rule for every deployment in this skill: only upload or publish when the user explicitly requests deployment, including login-free deployment. If the user asks to deploy without naming a target platform, first confirm they want EdgeOne Makers. Once deployment is requested, do not ask again for permission or deployment mode: use authenticated deployment when already logged in, or login-free deployment when verified unauthed, eligible, and explicitly chosen. Honor any user-specified mode and existing project target; do not bypass authentication errors or eligibility checks. A demo, local preview, or missing account alone is not consent.**

- **Explicit login-free intent** — the user says "免登录", "不用登录", "anonymous", or "don't make me sign up"

In this case the 60-minute expiry + claim-later model *is* the right answer, so asking is pure friction. Go straight to Step 3, and present the result with the fixed template in Step 4 (claim link + 60-minute window) — the template already tells the user how to keep it if they change their mind. Exception: when Step 1 found server-side code, do not run Step 3 yet. Give the explanation from Step 1 first, because that deploy will fail; run it only when the user insists.

**Everything else — ask.** Do not guess from the task type or environment state that login-free deployment is what the user wants; guessing wrong silently deploys something they wanted to keep.

**How to ask (when asking):** present the choice with the IDE's selection control (e.g. `ask_followup_question`). If Step 1 found server-side code, give the explanation from Step 1 in the same message, before the options: a login-free deploy will fail, login is the way to make it work. The option labels deliberately avoid the word "anonymous" — it is jargon and confuses non-technical users. Present these two options **exactly**, in the user's language. Do not paraphrase the labels, do not add caveats to the options themselves, and do not mention "anonymous" to the user at all — when you must name the concept, call it **"login-free deployment" / 「免登录部署」**, never "anonymous deploy / 匿名部署".
The option text must be placed in the `label` exactly as is; it must not be split into the `description`.

**English-speaking user — present exactly these two options:**

> - **Publish now, log in later** — No login needed. Get a preview link right away; you can log in and claim the site whenever you're ready.
> - **Log in, then publish** — Log in to your EdgeOne Makers account first; the site is saved straight to your account.

**Chinese-speaking user — present exactly these two options:**

> - **直接发布，无需登录**
> - **登录后发布**

Map their pick to the flow:

- **Publish now, log in later** → this is the anonymous deploy path — continue to **Step 3**.
- **Log in, then publish** → go to **Login** (browser flow), then continue with the normal deploy.

⛔ **Do not over-promise what claiming gives them.** Say the project is *kept* / *saved to their account*, and nothing more. Specifically, do **not** say "no access restrictions", "permanently yours", or anything implying the URL is then unconditionally public and final — a claimed project can still need a custom domain and, for mainland-China access, ICP filing. Do **not** raise custom domains, ICP filing, or DNS at this point either: the user is deciding whether to log in, and those concepts are noise here. The claim page walks them through next steps.

### Step 3: Deploy

```bash
export PAGES_SOURCE=skills
makers deploy --platform <platform> --anonymous --json
```

Add `--site china` or `--site global` only when the site must be pinned (the user told you which, or CI needs determinism). Otherwise omit it — **the CLI detects the site itself** from its own egress IP. Do not probe for the site yourself and do not synthesise `--site` from your own check.

Do **not** pass `-n`, `-e`, or `--area` — they are ignored under `--anonymous`. The project name is generated automatically.

### Step 4: Start the claim listener, then present the result

Parse the **last line** of the deploy stdout as JSON (human-readable output precedes it). Fields are **camelCase**: `url`, `projectId`, `deploymentId`, `anonymousToken`, `claimUrl`, `claimCommand`, `expiresAt`, `site`.

**Start the claim listener only with the user's consent.** It saves login credentials into this project (`.edgeone/auth.json`) once claiming completes, so tell the user and get consent first. With consent, run it in the background — it must be listening before the user clicks the claim link, or the login state never reaches the CLI and the next deploy would create a second anonymous project:

```bash
makers login --claim --local --json
```

Run it with `run_in_background`. Right away it prints `Open this link to log in and claim your project:` followed by the link itself as a plain line on stderr, then keeps listening (up to 60 minutes). Grab that link. ⛔ **This URL — not the `claimUrl` field from the deploy JSON — is the claim link you show the user.** Only this link chains login → claim page → callback to the CLI. The bare `claimUrl` from deploy output would claim the project without telling the CLI, and the user's next deploy would go to a new anonymous project instead of the claimed one. The last stdout line is the final result: `{"status":"success", …, "linked":true}` once the project is claimed and linked.

⛔ **The listener is invisible to the user — never narrate it.** Do not tell the user a listener/监听器 is running, that you are "waiting for the claim callback", or any other internal mechanism status (state files, JSON parsing, ports). The user-facing surface is exactly one thing: the template below. Claiming is presented as "open the link and sign in", not as a process you are watching.

⛔ **Send the template as its own message, after the deploy command has fully returned.** Do not emit it in the same message in which you ran the deploy, do not attach it to the command's output, and do not print it while the command is still running. In WorkBuddy, content emitted alongside a running/finished command can be folded into a collapsible process message — if that happens, the user never sees the URL or the claim link. Wait for the Bash call to end, then send the template alone as your next reply.

⛔ **This is a fixed template, not a suggestion.** Reproduce it exactly: same four lines, same order, same emoji, same separator. Substitute **only** `<url>` (from the deploy JSON) and `<claimLink>` (the link `login --claim` prints on stderr). Do not reword, merge, split, or reorder lines. Do not add a sentence before or after it. Do not append project ID, deployment ID, console URL, `expiresAt`, next steps, or commentary of any kind.

**English-speaking user — emit exactly this:**

> 🌐 **Live URL**: `<url>`
>
> ---
>
> ⏳ **This link expires in 60 minutes**.
>
> 👉 [Claim this project](<claimLink>) — please claim it within 60 minutes.

**Chinese-speaking user — emit exactly this:**

> 🎉 部署成功
> 🌐 **访问地址**：`<url>`
>
> ---
>
> ⏳ **该链接 60 分钟后失效**。
>
> 👉 [认领这个项目](<claimLink>) —— 请在 60 分钟内完成认领。

For any other language, translate **this** template and nothing more — keep the four lines, the emoji, the separator, and the exact same content. Do not take the freedom to add or explain.

Afterwards, stop. Anything you feel like adding here — what claiming unlocks, custom domains, ICP filing, DNS, console navigation, an offer to claim on their behalf — is prohibited by critical rules 13 and 14. Answer those topics only if the user asks.

### After the user claims

The background `login --claim` process exits on its own when the console relays the result. When it exits 0 with `{"status":"success",...,"linked":true}`:

- the CLI is logged in (credentials saved, plus `.edgeone/auth.json` from `--local`),
- the project is linked (`.edgeone/project.json`),
- `.edgeone/anonymous.json` is removed.

Tell the user plainly, in their language: the project is now in their account, and any further deploys will update that same project. Then use the normal deploy flow (`makers deploy --platform <platform> --json`) with the same confirmed host label for all later deploys.

A non-zero listener exit does not prove the project is unclaimed: a remote claim may have completed before local persistence failed. Check effective identity, current directory association and the confirmed project's remote ownership through supported CLI/tools without extracting tokens. Do not relaunch login, redeploy or replay a possibly consumed result while status is uncertain. Only after confirming that the original claim did not complete and the user still wants it should a fresh listener/link be created.

If the user asks you to "帮我认领" / "claim it for me": share the same link while the listener is active. If it ended, verify original status first as above; do not assume expiry means no remote completion. Never print the CLI claim command — `makers claim` remains a supported headless/CI route, not a desktop user's terminal instruction.

For the full JSON schema, rate limits, error codes, state-file fields, and site-resolution rules, see [references/anonymous-deploy.md](../skills/edgeone-makers-tools/references/makers-deploy/references/anonymous-deploy.md).

---

## ⚠️ Parse Deploy Output (Critical)

### Preferred: `--json`

When deploy is run with `--json`, stdout is a single JSON object — parse that
directly, no regex / ANSI cleanup needed (progress logs go to stderr):

```json
{"status":"success","url":"https://my-project-abc123.edgeone.run?eo_token=<token>&eo_time=<timestamp>","type":"preset","projectId":"makers-xxxxxxxx","deploymentId":"dpxxxxxxxxxx","consoleUrl":"https://console.tencentcloud.com/edgeone/pages/project/makers-xxxxxxxx/deployment/dpxxxxxxxxxx","isTld":0,"accessUrlSigned":true}
```

On failure stdout stays empty, one `{"error":{"category","code","message"}}` line goes to
stderr, and the process exits non-zero — read stderr for the reason.

Use `url` (full, with query string), `projectId`, and `consoleUrl` directly.

### Fallback: text output (no `--json`)

After `makers deploy` succeeds, the CLI outputs:

```
[cli][✔] Deploy Success
EDGEONE_DEPLOY_URL=https://my-project-abc123.edgeone.cool?<auth_query_params>
EDGEONE_DEPLOY_TYPE=preset
EDGEONE_PROJECT_ID=makers-xxxxxxxx
[cli][✔] You can view your deployment in the EdgeOne Makers Console at:
https://console.cloud.tencent.com/edgeone/pages/project/pages-xxxxxxxx/deployment/xxxxxxx
```

**Extraction rules:**

| Field | How to extract | ⛔ Warning |
|-------|---------------|-----------|
| **Access URL** | Full value after `EDGEONE_DEPLOY_URL=` | **Include the full query string** (`?` and everything after) — without these params the page will not load |
| **Project ID** | Value after `EDGEONE_PROJECT_ID=` | — |
| **Console URL** | Line after "You can view your deployment..." | — |

⚠️ **URL Integrity Rules (read before composing your reply):**

| Rule | Detail |
|------|--------|
| **Every mention must be complete** | If you write the URL in a table, a list, a footnote, a comparison, or any secondary location — it MUST still include the full query string. No exceptions. |
| **No visual "cleanup"** | Do not shorten the URL to make a table look nicer. A truncated URL is broken, not clean. |
| **Concrete, not abstract** | Use the actual URL from deploy output. Do not replace query params with `...` or `(params omitted)` or any placeholder in user-facing text. |
| **Self-check before sending** | Search your draft for `.edgeone.cool` — every hit must have `?eo_token=`. |

> 🌐 **Live URL**: `https://my-project-abc123.edgeone.cool?eo_token=abc123&eo_time=1234567890`
>
> ---
>
> - **Console URL**: `https://console.cloud.tencent.com/edgeone/pages/project/...`
>
> ℹ️ Note: This preview URL is for quick deployment verification. When accessed from mainland China, the link may become restricted (e.g., 401) after some time or when shared, due to domain ICP filing status or CDN acceleration policies. For long-term stable public access, bind a custom domain with proper ICP filing.

---

## Error Handling

| Error | Solution |
|-------|----------|
| `command not found: edgeone` | Install per [makers-setup](../skills/edgeone-makers-tools/references/makers-setup/SKILL.md#install-the-cli) |
| CLI version < 1.0.2 | Upgrade per [makers-setup](../skills/edgeone-makers-tools/references/makers-setup/SKILL.md#install-the-cli) and verify. If the required release is not available yet, report it and stop rather than continuing with old commands |
| Required workspace/JSON/link/anonymous flags missing | Verify the actual binary path and installed package version; this Skill requires CLI ≥ 1.0.2 with those capabilities. An unavailable public release is not solved by repeated installs, legacy flags or token fallbacks |
| Browser does not open during login | Display the original waiting link and verify whether CLI or host owns browser opening; do not start a second login solely on elapsed time |
| Explicit authenticated=false / legacy text "not authenticated" | Complete supported agent login; exit 1 alone is not proof of missing credentials |
| authenticated=null / service or local-file error | Report safe cause and retry only the failed verification when appropriate; do not relogin automatically |
| Non-interactive deploy says "browser login is unavailable" | Desktop Skill: targeted `workspace use`, or `login --workspace` with agent interaction when that workspace has no saved token; then complete authentication and retry the original task. Browserless CI: safely injected credentials; do not silently switch project targets |
| Deploy seems to hang at `[DeployStatus] Deploying...` | Non-TTY emits heartbeat lines; it is NOT stuck. If a wrapper still mis-detects, use `--json` or run in background and poll. Do not kill it |
| Auth error with token | Token may be expired — regenerate at the console |
| Login appears successful but deployment/identity has a different target | Verify same-directory effective identity, explicit credential sources and original project binding. Pending selection is not completed login; do not guess browser session reuse or delete auth files |
| `makers whoami` shows an unexpected account | Ask the user to confirm the intended account and credential source; use account switch only when authorized, not as workspace switching |
| Explicit project quota exceeded | Stop creating. Ask the user to manage unused projects themselves or confirm an existing project in the intended workspace; verify and link that target first. Do not delete projects or pass another name to bypass a bound directory. A generic creation error alone does not prove quota exhaustion |
| PROJECT_ALREADY_EXISTS | Creation was refused; verify the existing project's ownership, then ask whether to link it or confirm another name. Never switch modes automatically |
| PROJECT_NOT_FOUND | Confirm the target name/workspace; linking an existing project does not authorize creation |
| A failed project query (any error other than `PROJECT_NOT_FOUND`) | Query failed, not proof of absence; do not create a replacement |
| LINK_CANCELLED | Respect cancellation and stop; generic legacy errors are not evidence of user cancellation |
| Build failure | Check logs — usually missing deps or bad build script |
| Login-free deploy fails on a project with Cloud Functions, SSR or Agent endpoints | Expected: these run on SCF and cannot be deployed without login. Tell the user, recommend login, and do not retry the same login-free deploy or strip the project's server-side code to force a pass |
| Login returned choices / already_logged_in, but target not verified | Follow the shared distinction: complete original pending login, or workspace use for an authenticated account. Never extract a token from cache or repeatedly replay a consumed result |
| `makers dev` requires linking or asks to create | Stop the blocked preview, confirm target and creation policy, explicitly link first, then restart dev preserving env. Do not use a name as permission to create or change an existing directory target |
| `curl` to the deploy URL returns 302 → DingTalk SSO login | Preview gateway requires browser-based `eo_token` validation (JS), which `curl` can't do. Open the full `?eo_token=...&eo_time=...` URL in a real browser — it validates the token and bypasses SSO. Not a code bug. |

---

For CLI command reference, environment variables, local dev setup, and token management details, see [references/command-reference.md](../skills/edgeone-makers-tools/references/makers-deploy/references/command-reference.md).
