# Schema migrations

## Contents

- [Ways to run SQL](#ways-to-run-sql)
- [Deploy-time migrations](#deploy-time-migrations)
- [Writing idempotent migrations](#writing-idempotent-migrations)
- [Template](#template)
- [Console SQL editor](#console-sql-editor)
- [Scripts and CI](#scripts-and-ci)

## Ways to run SQL

| Method | When to use |
|--------|-------------|
| **Deploy-time migrations** — `edgeone.json` + `db/migrations/*.sql` | Schema that belongs to the project and must exist in every environment it is deployed to. The default for generated apps. |
| **Console SQL editor** | One-off changes, data fixes, and exploring what each identity can see. |
| **Control-plane API** — `ExecuteDatabaseStatement` | Schema changes driven from a script or CI pipeline outside the deploy. |

All three run as the **database owner**: grants and RLS do not restrict them.

## Deploy-time migrations

Declare a migrations directory in the project's `edgeone.json`:

```json
{
  "integrations": {
    "postgres": {
      "migrations": "db/migrations"
    }
  }
}
```

Once a database is bound to the project, CI applies every `db/migrations/*.sql` file during deployment. The app's tables, grants, and RLS policies are therefore in place when the deployment starts serving.

```text
my-app/
├── edgeone.json
├── db/
│   └── migrations/
│       └── 0001_init.sql       # tables, GRANTs, RLS policies
└── cloud-functions/
    └── api/
```

> If the project already has an `edgeone.json`, add the `integrations.postgres.migrations` key to it — keep the existing settings.

## Writing idempotent migrations

Migrations are applied again on later deployments, so each file must be safe to run twice.

- Create tables with `CREATE TABLE IF NOT EXISTS`.
- Replace policies in pairs: `DROP POLICY IF EXISTS <name> ON <table>;` then `CREATE POLICY <name> …`.
- `GRANT` and `ALTER TABLE … ENABLE ROW LEVEL SECURITY` are safe to repeat.
- Put tables, grants, and policies that depend on each other in order inside the same file.
- Prefix file names with a zero-padded sequence (`0001_init.sql`, `0002_…`) so the order is visible.

## Template

The shape used by the official guestbook example — tables, RLS, grants, then policies:

```sql
-- Idempotent: safe to re-run on every deployment.
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.users(id),
  body text not null,
  created_at timestamptz not null default now()
);

alter table public.messages enable row level security;

grant usage on schema public to "authenticated";
grant select, insert, update, delete on table public.messages to "authenticated";

-- Everyone who is logged in can read; only the author may write
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages
for select to "authenticated"
using (true);

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
for insert to "authenticated"
with check (author_id = auth.uid());
```

For the policies that restrict update and delete to the author, and for a server-only credentials table, see [permissions-and-rls.md](permissions-and-rls.md) and the [guestbook example](https://github.com/TencentEdgeOne/makers-pg-example).

## Console SQL editor

Open the database → 「SQL 编辑器」, paste the SQL, and click 「运行」. Built-in templates live under 「参考 → 模板 → 入门」 and 「参考 → 模板 → 权限与 RLS」 — for example 「创建表」 and 「向浏览器开放只读」.

| Limit | Value |
|-------|-------|
| Statement length | 10,000 characters per run |
| Result size | First 200 rows |
| Not supported | Top-level `BEGIN` / `COMMIT` / `ROLLBACK`, `CREATE EXTENSION`, `COPY` |
| Timeout (managed SQL) | 15 seconds |

The editor keeps the last 20 statements run on the machine. Because it runs as the owner, a row visible here may still be invisible to the app — check grants and policies on the 「表结构」 page.

## Scripts and CI

The control-plane API can execute SQL through `ExecuteDatabaseStatement`, which makes it suitable for pipelines that do not deploy through the platform. The request and response formats are listed with the other 「数据库相关接口」 in the [Makers API reference](https://makers.edgeone.link/document/makers-api).
