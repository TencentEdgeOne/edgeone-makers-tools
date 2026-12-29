---
slug: edgeone-makers-tools
display_name: EdgeOne Makers
display_name_en: EdgeOne Makers
displayName: EdgeOne Makers
description_zh: >-
  EdgeOne Makers 平台开发技能包，覆盖 Web 框架、AI Agent、云函数、边缘函数、KV 与 Blob 存储、PostgreSQL 数据库、中间件、Vercel 应用与 Agent 项目迁移、脚手架、环境适配和部署流程。
description_en: >-
  EdgeOne Makers platform development skills for web frameworks, AI agents, Cloud Functions, Edge Functions, KV and Blob storage, PostgreSQL, middleware, Vercel and agent project migration, scaffolding, environment adaptation, and deployment.
version: "2.5.1"
author: edgeone
name: edgeone-makers-tools
license: MIT
description: >-
  EdgeOne Makers platform development router — the single entry point for building,
  storing data, and deploying on Tencent EdgeOne Makers. Trigger whenever the user
  develops, scaffolds, or deploys anything on EdgeOne Makers / EdgeOne Pages: AI agents
  (DeepAgents, LangGraph, CrewAI, OpenAI/Claude SDK), Cloud Functions (Node/Go/Python),
  Edge Functions (V8), KV + Blob storage, PostgreSQL (managed relational database —
  including "create a database", "bind a database", "run SQL", "建库" through the `makers db` CLI),
  middleware, CLI usage, project scaffolding, and — importantly — persisting dynamic
  site data (messages, uploads, votes, save-state): PostgreSQL for structured rows,
  Blob for files and blob-shaped data when there is no managed PostgreSQL binding.
  Also trigger on "connect to EdgeOne Makers", "set up Makers MCP", "接入 EdgeOne", "连接 Makers MCP",
  Vercel application migration ("Vercel to EdgeOne", "从 Vercel 迁移"),
  "deploy to EdgeOne", "上线", "发布", "部署到 EdgeOne". This SKILL is a routing table;
  read only the sub-skill relevant to the current task, never all of them at once.
metadata:
  author: edgeone
  version: "2.5.1"
---

# EdgeOne Makers Skills

**Read `references/makers-setup.md` first, before any EdgeOne action in a session.** One look decides whether the session uses Makers MCP or the CLI: MCP when its tools are in the session or merely disabled in the host; otherwise the CLI, with no MCP check per task.

Before the first CLI command, follow the same file to install and verify the CLI (floor `>= 1.0.2`) and set `PAGES_SOURCE=skills`; if the required public package is not available yet, stop rather than repeatedly upgrading or falling back to old commands. Writing code or reading these guides alone does not require CLI installation. Standalone usage keeps `agent` interaction; neither an MCP server nor an expert team is a prerequisite. Database commands are different: they run through the separate `makers` CLI (package `@edgeone/makers`), which has its own install and check — see `references/makers-database.md`.

Before any CLI deployment, follow `references/makers-cli.md#deployment-platform-attribution`: verify deploy help exposes `--platform`, then pass the confirmed host label (or `skill-unknown`) on every deployment. Do not infer the host from a model or SDK; keep the legacy interaction marker separate from attribution.

When you need EdgeOne Makers platform development guidance, read the matching Skill based on the task:

| Task | Read |
|------|------|
| Read first in every session: Makers MCP or the CLI, install the CLI, `PAGES_SOURCE`, MCP setup | references/makers-setup.md |
| Web framework support — which adapter, build output, 404, and unsupported features (Next.js, Nuxt, Astro, SvelteKit, React Router, TanStack Start, Vike, Vite, Hugo) | references/makers-frameworks.md |
| AI Agent development (DeepAgents, LangGraph, Claude SDK, OpenAI Agents, CrewAI) | references/makers-agents.md |
| Migrate a Vercel application or existing AI agent project to Makers | references/makers-migration.md |
| Deploy project to EdgeOne | references/makers-deploy.md |
| Edge Functions (V8 lightweight functions) | references/makers-edge-functions.md |
| Cloud Functions (Node.js / Go / Python APIs) | references/makers-cloud-functions.md |
| KV + Blob Storage | references/makers-storage.md |
| PostgreSQL — create, bind, inspect, or delete a database and run SQL with `makers db`; tables, joins, transactions, per-user row isolation: `@edgeone/makers-pg`, GRANT + RLS, SQL migrations | references/makers-database.md |
| Persist dynamic data for a site (messages, uploads, votes, save-state) — structured rows with relations or per-user access → PostgreSQL; files and blob-shaped data → Blob | references/makers-storage.md |
| Middleware (auth, rewrites, routing) | references/makers-middleware.md |
| CLI command reference | references/makers-cli.md |
| Project structure / scaffolding | references/makers-recipes.md |
| Environment adaptation (WorkBuddy / sandbox / CI) | references/makers-env-adaption.md |

⚠️ Only read the Skill relevant to the current task. Do not load all skills at once.

A full-stack framework that needs a platform adapter previews correctly and deploys
broken without one, and no gate catches it — so when a request names a framework, read
`makers-frameworks` before writing the config.
