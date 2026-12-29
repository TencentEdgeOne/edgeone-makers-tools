# PostgreSQL setup and project binding

## Contents

- [Concepts](#concepts)
- [Create a database](#create-a-database)
- [Bind a project](#bind-a-project)
- [Environment variables](#environment-variables)
- [Local development](#local-development)
- [Browser access](#browser-access)
- [Console reference](#console-reference)
- [Automation](#automation)

## Concepts

| Concept | Rule |
|---------|------|
| **Database** | Created under a **workspace**, independent of any project. Deleting a project does not delete the database or its data. Every member with access to the workspace is an **owner** of its databases. |
| **Region** | Chosen at creation, never changed afterwards: 广州 (`ap-guangzhou`) or 新加坡 (`ap-singapore`). Pick the region closest to the users. |
| **Project binding** | A database must be bound to a project before the project can use it. One database can bind many projects; one project can bind many databases by giving each binding a different variable prefix. Only projects in the **same workspace** can be bound. |
| **Variable prefix** | Set per binding, default `MY_PG`. The platform injects `<PREFIX>_URL`, `<PREFIX>_PUBLISHABLE_KEY`, and `<PREFIX>_SECRET_KEY` into the bound project, plus the frontend pair `NEXT_PUBLIC_<PREFIX>_URL` and `NEXT_PUBLIC_<PREFIX>_PUBLISHABLE_KEY` (never the secret key). |

## Create a database

1. In the console, switch the workspace to 「存储 → PostgreSQL」. The first time, click 「立即申请」 and wait for approval.
2. Click 「创建数据库」, enter a **name**, an optional **alias** (defaults to the name), and a **region**, then submit.
3. Name, alias, and region are permanent. Changing any of them later means creating a new database and migrating the data.

## Bind a project

1. Open the database detail page → 「项目绑定」 (or the top-right 「绑定项目」 button).
2. Select a project in the same workspace, confirm the variable prefix, and click 「绑定」.
3. **Redeploy the project.** The environment variables are injected on the next deployment, not on the binding request.

Unbinding and changing a prefix follow the same path and also need a redeploy.

## Environment variables

| Variable | Value | Where it may be used |
|----------|-------|----------------------|
| `<PREFIX>_URL` | Data API address | Server and browser |
| `<PREFIX>_PUBLISHABLE_KEY` | Public key (`pk_…`) | Server and browser — anonymous users, or logged-in users when paired with a user token |
| `<PREFIX>_SECRET_KEY` | Private key (`sk_…`) | **Server only** — Cloud Functions |
| `NEXT_PUBLIC_<PREFIX>_URL` | Same value as `<PREFIX>_URL` | Browser — added automatically by the binding |
| `NEXT_PUBLIC_<PREFIX>_PUBLISHABLE_KEY` | Same value as `<PREFIX>_PUBLISHABLE_KEY` | Browser — added automatically by the binding |

> ⛔ **Never choose a framework-public prefix.** `NEXT_PUBLIC_`, `VITE_`, `PUBLIC_`, `REACT_APP_`, and similar prefixes are copied into the frontend build. A binding named `NEXT_PUBLIC_MY_PG` would publish `NEXT_PUBLIC_MY_PG_SECRET_KEY` in the client bundle. Bind with a neutral prefix such as `MY_PG`.

**Resetting a leaked private key.** Database detail → top-right 「⋯」 → 「重置私钥」. A new private key is generated and the old one stops working immediately; the public key is unaffected. After a reset, redeploy every bound project and update local `.env.local` files.

## Local development

Binding injects variables into deployments only. For local development in a directory linked with `makers link`, run `makers env pull` (or start `makers dev`): all five variables are written to `.env`, private key included, so keep `.env` out of Git. Without the CLI, copy the variables into `.env.local` — the 「项目绑定」 page has a one-click copy in `.env` format, and the 「概览」 page shows ready-made snippets for `.env`, server, and browser (keys hidden by default).

## Browser access

Only `<PREFIX>_URL` and `<PREFIX>_PUBLISHABLE_KEY` may reach the browser. The browser can then read or write only tables that have been granted to `anon` (or to `authenticated`, when a user token is attached) and are protected by RLS. See [permissions-and-rls.md](makers-database-permissions-and-rls.md).

A deployment already receives `NEXT_PUBLIC_<PREFIX>_URL` and `NEXT_PUBLIC_<PREFIX>_PUBLISHABLE_KEY` with the binding, so no extra variable is needed for a framework that exposes variables by prefix (Next.js, Vite). Locally, add the same two public variables to `.env.local`:

```bash
# .env.local — Next.js example; publish only the public pair
MY_PG_URL=<from binding>
MY_PG_PUBLISHABLE_KEY=<from binding>
MY_PG_SECRET_KEY=<from binding>

NEXT_PUBLIC_MY_PG_URL=<same value as MY_PG_URL>
NEXT_PUBLIC_MY_PG_PUBLISHABLE_KEY=<same value as MY_PG_PUBLISHABLE_KEY>
```

```javascript
import { createClient } from "@edgeone/makers-pg";

const browserDb = createClient(
  process.env.NEXT_PUBLIC_MY_PG_URL,
  process.env.NEXT_PUBLIC_MY_PG_PUBLISHABLE_KEY,
);
```

## Console reference

Open a database to reach these pages. The header shows the database ID, status, region, creation time, number of bound projects, and storage usage.

| Page | What it does |
|------|--------------|
| **概览** | `.env`, server, and browser snippets (click 「显示密钥」 to reveal keys) and the getting-started steps. |
| **项目绑定** | Bind and unbind projects, change a prefix, copy the variables in `.env` format. |
| **SQL 编辑器** | Run SQL as the **database owner** — grants and RLS do not apply. Keeps the last 20 statements run on this machine. Offers scenario and template SQL under 「参考 → 模板」. |
| **数据浏览** | Page through table data (50 rows per page), grouped by `public` / `private`. Switch the identity — owner, anonymous user, logged-in user (needs a UUID user ID) — to see exactly what each one can read. |
| **表结构** | Read-only view of columns, types, constraints, and defaults, plus the grants, RLS status, and policies of `public` tables for anonymous and logged-in users. Make changes in the SQL editor. |

The top-right 「⋯」 menu offers 「重置私钥」 and 「删除数据库」. Deleting a database is irreversible: all data is lost, both keys stop working immediately, and every project binding is removed.

## Automation

Prefer the `makers db` commands of the `makers` CLI — creating a database, binding it, running SQL, and inspecting quota — so the work can be driven from a conversation; see [cli.md](makers-database-cli.md). For database Actions that no command exposes, call them directly with `makers api <Action> --data '<json>'` (`makers api --list` shows the known ones, `--dry-run` prints the request without sending it). The raw request and response fields are documented under 「数据库相关接口」 in the [Makers API reference](https://makers.edgeone.link/document/makers-api). For schema that ships with the project, prefer deploy-time migrations — see [migrations.md](makers-database-migrations.md).
