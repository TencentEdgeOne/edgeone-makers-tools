---
name: edgeone-makers-database
description: >-
  EdgeOne Makers PostgreSQL — the managed relational database (Beta). Use when an app
  needs tables with filtering, sorting, joins, transactions, or per-user row isolation,
  or when the user asks to create, bind, inspect, or delete a database or run SQL from a
  conversation: the `makers db` CLI commands, creating and binding a database, the
  @edgeone/makers-pg SDK, GRANT + row-level security (RLS), user tokens, SQL migrations,
  quotas, and error codes.
pathPatterns:
  - cloud-functions/**
  - db/migrations/**
validate:
  - pattern: "(NEXT_PUBLIC|VITE|PUBLIC|REACT_APP)_[A-Z0-9_]*SECRET_KEY"
    message: "A framework-public variable that holds *_SECRET_KEY ships the database private key to the browser. Bind with a neutral prefix such as MY_PG and expose only *_URL and *_PUBLISHABLE_KEY. See makers-database/references/setup.md."
  - pattern: "\\.from\\(\\s*[\"'](?:public|private)\\."
    message: "from() takes a bare public table name such as from(\"notes\"); a schema-qualified name fails locally with RESOURCE_NOT_EXPOSED. See makers-database/references/sdk.md."
  - pattern: "makers\\s+db\\s+credential\\b[^\\n|>]*--json|--json[^\\n|>]*makers\\s+db\\s+credential\\b"
    message: "db credential --json prints the private key sk_ in plain text on stdout. Pipe it straight into .env.local instead of letting it reach the transcript. See makers-database/references/cli.md."
metadata:
  author: edgeone
  version: "1.0.0"
---

# EdgeOne Makers PostgreSQL

EdgeOne Makers PostgreSQL is a **managed relational database** (Beta) for structured business data — users, orders, messages — that needs a table schema, filtering, sorting, joins, transactions, or per-user row isolation. Apps read and write through an **HTTPS Data API** (PostgREST-compatible); there is no connection pool, no database account, and no `postgres://` connection string.

> 🟡 **PostgreSQL is in Beta.** It is free during Beta and quota-limited per workspace plan. Access requires a one-time application in the console. Expect quotas and limits to change — check [references/limits-and-troubleshooting.md](../skills/edgeone-makers-tools/references/makers-database/references/limits-and-troubleshooting.md) before promising numbers to a user.

> 🔒 **IRON RULE — the private key (`sk_…`, `<PREFIX>_SECRET_KEY`) stays on the server.** Use it only in Cloud Functions. Never send it to a browser, never commit it, and never bind a database with a framework-public prefix (`NEXT_PUBLIC_`, `VITE_`, `PUBLIC_`, `REACT_APP_`) — that prefix would publish `<PREFIX>_SECRET_KEY` into the frontend bundle.
>
> 🔒 **IRON RULE — never combine the private key with a user token.** `sk_` + `Authorization: Bearer <userToken>` on the same request returns `403 API_KEY_FORBIDDEN`. User requests use the publishable key (`pk_`) plus the token; the private key is used alone.
>
> 🔒 **IRON RULE — every table exposed to a browser gets RLS and a policy.** A new table is not granted to anonymous or logged-in users. Before you `GRANT` a table to `anon` / `authenticated`, enable row-level security and add a policy — otherwise anyone with the publishable key reads and writes every row.
>
> ⛔ **No direct connections.** Tools that need a TCP Postgres connection (`pg`, Prisma, Drizzle, TypeORM, `psql`) cannot reach this database. Use `@edgeone/makers-pg` (JavaScript / TypeScript) or call the PostgREST-compatible HTTPS Data API directly.
>
> ⚠️ **Binding changes need a redeploy.** `<PREFIX>_URL`, `<PREFIX>_PUBLISHABLE_KEY`, and `<PREFIX>_SECRET_KEY` are injected on the project's **next deploy**. After binding, unbinding, or changing the prefix, redeploy — "env variable is undefined" in a function almost always means this step was skipped.
>
> 🖥️ **IRON RULE — manage databases through the `makers db` CLI, not the console.** When the user asks to create, bind, inspect, or delete a database or to run SQL, use `makers db …` so the work happens in the conversation. Pass `--json` on every command, run `delete` / `unbind` / `rotate` / `rebind` only after the user agrees in chat (they also need `--yes`), never add `--all` unasked, and never let the output of `db credential` reach the chat. Details: [references/cli.md](../skills/edgeone-makers-tools/references/makers-database/references/cli.md).

## Choose the right store

| Need | Use |
|------|-----|
| Fixed structure, filtering, sorting, joins across tables, transactions, per-user row isolation | **PostgreSQL** — this Skill |
| Small key-value pairs (counters, config, sessions) | KV → [../makers-storage/SKILL.md](../skills/edgeone-makers-tools/references/makers-storage/SKILL.md) |
| Images, files, uploads, AI-generated content | Blob → [../makers-storage/SKILL.md](../skills/edgeone-makers-tools/references/makers-storage/SKILL.md) |
| Files or a handful of JSON documents, with no relational queries | Blob → [../makers-storage/SKILL.md](../skills/edgeone-makers-tools/references/makers-storage/SKILL.md) |

| | PostgreSQL | KV | Blob |
|---|---|---|---|
| Runtime | Cloud Functions and browser (recommended) | Edge Functions only | Edge Functions / Cloud Functions |
| Access | `makers db create` → `makers db bind` (or the console) → `@edgeone/makers-pg` or HTTPS Data API | Global variable bound by name | `@edgeone/pages-blob` |
| Consistency | Strong (transactions + RLS) | Eventually consistent (edge cache up to 60 s) | Eventual by default; `consistency: "strong"` per read |

## Quick start

1. **Create the database** — console: 「存储 → PostgreSQL」 → 「创建数据库」. Name, alias, and region (广州 `ap-guangzhou` / 新加坡 `ap-singapore`) cannot be changed later.
2. **Create a table** — database detail → 「SQL 编辑器」. The editor runs as the database owner, so it ignores grants and RLS.

```sql
CREATE TABLE public.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.notes (body) VALUES
  ('欢迎使用 Makers PostgreSQL'),
  ('这是示例内容'),
  ('在云函数里查询并展示这 3 条数据');
```

3. **Bind the project** — database detail → 「项目绑定」 → choose a project in the same workspace, confirm the variable prefix (default `MY_PG`) → 「绑定」, then **redeploy the project**.
4. **Query from a Cloud Function.**

```bash
npm install @edgeone/makers-pg
```

```javascript
import { createClient } from "@edgeone/makers-pg";

export async function onRequest({ env }) {
  // env.MY_PG_SECRET_KEY = service role: bypasses RLS. Server-side only.
  const db = createClient(env.MY_PG_URL, env.MY_PG_SECRET_KEY);

  const { data, error } = await db
    .from("notes")
    .select("id, body, created_at");

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(data);
}
```

`GET /api/notes` returning the three sample rows means the binding works.

## Same steps from the command line

The `makers` CLI (package `@edgeone/makers`) does all of it without the console. Check it first: `makers db --help` must list `create`, `sql`, and `bind`, and `makers login` must be done.

```bash
makers db create notes --database-region ap-singapore --json
makers db detail <db> --json            # wait for Status: READY
makers db sql <db> -c "CREATE TABLE IF NOT EXISTS public.notes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())" --json
makers db bind <db> --alias MY_PG --json  # uses the project linked in this directory
```

Then redeploy the project so the three variables are injected. The full command table, the agent rules, and the error codes are in [references/cli.md](../skills/edgeone-makers-tools/references/makers-database/references/cli.md).

## Routing

| Task | Read |
|------|------|
| `makers db` commands: create, bind, run SQL, credentials, destructive commands, CLI error codes, the `@edgeone/makers-sdk` control plane | [references/cli.md](../skills/edgeone-makers-tools/references/makers-database/references/cli.md) |
| Create a database, bind a project, env variables, local dev, console pages | [references/setup.md](../skills/edgeone-makers-tools/references/makers-database/references/setup.md) |
| `createClient`, query builders, filters, insert/update/delete/upsert, `rpc()`, user tokens, error codes | [references/sdk.md](../skills/edgeone-makers-tools/references/makers-database/references/sdk.md) |
| Identities, `GRANT`, RLS policies, user login, per-user data isolation | [references/permissions-and-rls.md](../skills/edgeone-makers-tools/references/makers-database/references/permissions-and-rls.md) |
| Schema changes in code: `edgeone.json` + `db/migrations`, idempotent SQL | [references/migrations.md](../skills/edgeone-makers-tools/references/makers-database/references/migrations.md) |
| Quotas, limits, empty results, permission errors, storage full | [references/limits-and-troubleshooting.md](../skills/edgeone-makers-tools/references/makers-database/references/limits-and-troubleshooting.md) |

## Official docs

Verified against these pages on 2026-12-14:

- [Quick start](https://makers.edgeone.link/document/postgresql-quick-start)
- [Management and limitations](https://makers.edgeone.link/document/postgresql-management-and-limitations)
- [Permissions and security](https://makers.edgeone.link/document/postgresql-permissions-and-security)
- [SDK reference](https://makers.edgeone.link/document/postgresql-sdk-reference)
- [Storage overview](https://makers.edgeone.link/document/storage-overview)
- [`@edgeone/makers-pg` on npm](https://www.npmjs.com/package/@edgeone/makers-pg)
- [Guestbook example (`TencentEdgeOne/makers-pg-example`)](https://github.com/TencentEdgeOne/makers-pg-example)
