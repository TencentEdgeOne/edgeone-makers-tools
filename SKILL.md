---
# --- SkillHub & Claude Code / npx skills 共用 frontmatter ---
slug: edgeone-makers-tools
name: edgeone-makers-tools
displayName: EdgeOne Makers
version: 2.5.0
license: MIT
description: >-
  EdgeOne Makers 全栈开发技能包 —— 涵盖 AI Agent 开发（DeepAgents、LangGraph、
  Claude SDK、OpenAI Agents、CrewAI）、云函数（Node.js/Go/Python）、边缘函数、
  KV 存储、PostgreSQL 数据库、中间件、Vercel 应用迁移及快速部署，帮助 AI 编程助手准确高效地在 EdgeOne 平台上构建和发布应用。
metadata:
  author: edgeone
  version: "2.5.0"
---

# EdgeOne Makers Skills

When you need EdgeOne Makers platform development guidance, read the matching Skill based on the task:

| Task | Read |
|------|------|
| Web framework support — which adapter, build output, 404, and unsupported features (Next.js, Nuxt, Astro, SvelteKit, React Router, TanStack Start, Vike, Vite, Hugo) | skills/edgeone-makers-tools/references/makers-frameworks/SKILL.md |
| AI Agent development (DeepAgents, LangGraph, Claude SDK, OpenAI Agents, CrewAI) | skills/edgeone-makers-tools/references/makers-agents/SKILL.md |
| Migrate a Vercel application or existing AI agent project to Makers | skills/edgeone-makers-tools/references/makers-migration/SKILL.md |
| Deploy project to EdgeOne | skills/edgeone-makers-tools/references/makers-deploy/SKILL.md |
| Edge Functions (V8 lightweight functions) | skills/edgeone-makers-tools/references/makers-edge-functions/SKILL.md |
| Cloud Functions (Node.js / Go / Python APIs) | skills/edgeone-makers-tools/references/makers-cloud-functions/SKILL.md |
| KV + Blob Storage | skills/edgeone-makers-tools/references/makers-storage/SKILL.md |
| PostgreSQL (managed relational database — `@edgeone/makers-pg`, GRANT + RLS, SQL migrations) | skills/edgeone-makers-tools/references/makers-database/SKILL.md |
| Middleware (auth, rewrites, routing) | skills/edgeone-makers-tools/references/makers-middleware/SKILL.md |
| CLI command reference | skills/edgeone-makers-tools/references/makers-cli/SKILL.md |
| Project structure / scaffolding | skills/edgeone-makers-tools/references/makers-recipes/SKILL.md |
| Environment adaptation (WorkBuddy / sandbox / CI) | skills/edgeone-makers-tools/references/makers-env-adaption/SKILL.md |

⚠️ Only read the Skill relevant to the current task. Do not load all skills at once.

## Agent efficiency (short sessions / limited context)

- Load at most **1–2** capability `SKILL.md` files per task; open a deep reference only when a rule explicitly requires it. The `makers deploy --platform <label> --json` line above is the complete deploy command — do not load `makers-deploy` just to look it up.
- Write the **minimum required project files first** (API/function files, then assets, `index.html` last). For a simple site or form, 2–3 files are enough. Avoid repeated version, `whoami`, or directory probes once the CLI is known to work; Cloud/Edge Function SDKs are supplied by the platform, so do not run local `npm install` just to write a handler.
- Batch tool calls where possible: load the needed docs in one call group, write the files in one group, then deploy. Do not interleave probing commands between file writes.
- As soon as the files are in place, run `makers deploy --platform <label> --json`. Show the **complete** `EDGEONE_DEPLOY_URL`, including `?eo_token=…&eo_time=…`, in user-visible text — never only in reasoning or a tool log.
- Never end a task without either the full URL or a concrete blocker stated plainly. Keep visible replies short and in the user's language; do not narrate silent checks.
