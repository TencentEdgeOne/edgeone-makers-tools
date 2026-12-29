# Schema migrations

## Contents

- [Ways to run SQL](#ways-to-run-sql)
- [Deploy-time migrations](#deploy-time-migrations)
- [Writing idempotent migrations](#writing-idempotent-migrations)
- [Template](#template)
- [Applying a file with the CLI](#applying-a-file-with-the-cli)
- [Console SQL editor](#console-sql-editor)
- [Scripts and CI](#scripts-and-ci)

## Ways to run SQL

| Method | When to use |
|--------|-------------|
| **Deploy-time migrations** — `edgeone.json` + `db/migrations/*.sql` | Schema that belongs to the project and must exist in every environment it is deployed to. The default for generated apps. |
| **`makers db sql`** — the `makers` CLI | Applying or re-applying a file, ad-hoc schema changes, and data fixes from a conversation or script. See [cli.md](makers-database-cli.md). |
| **Console SQL editor** | One-off changes in the browser and exploring what each identity can see. |
| **Control-plane API** — `ExecuteDatabaseStatement` | Pipelines that cannot install the CLI; also reachable as `makers api ExecuteDatabaseStatement`. |

All of them run as the **database owner**: grants and RLS do not restrict them.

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

For the policies that restrict update and delete to the author, and for a server-only credentials table, see [permissions-and-rls.md](makers-database-permissions-and-rls.md) and the [guestbook example](https://github.com/TencentEdgeOne/makers-pg-example).

## Applying a file with the CLI

With the `makers` CLI, a migration file can be applied at any time from the project directory:

```bash
makers db sql <db> -f db/migrations/0001_init.sql --json
```

The CLI splits the file on `;` (ignoring semicolons inside strings, quoted identifiers, dollar-quoted function bodies, and comments) and sends the statements **one by one, with no transaction around them**. If a statement fails, the command stops and reports how many statements already ran; those earlier statements stay applied. That is the second reason migration files must be safe to run twice. An `UPDATE` or `DELETE` without `WHERE` is refused unless `--all` is passed. The full behavior is in [cli.md](makers-database-cli.md).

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

In a pipeline that has the `makers` CLI, apply the files with `makers db sql <db> -f <file> --json` after the database is `READY`. Without the CLI, the control-plane API can execute SQL through `ExecuteDatabaseStatement`. The request and response formats are listed with the other 「数据库相关接口」 in the [Makers API reference](https://makers.edgeone.link/document/makers-api).
