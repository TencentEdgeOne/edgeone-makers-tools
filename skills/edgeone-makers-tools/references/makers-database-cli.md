# Managing databases with the `makers` CLI

## Contents

- [Install and check](#install-and-check)
- [Rules for agents](#rules-for-agents)
- [Command reference](#command-reference)
- [Workflows](#workflows)
- [Output and error shape](#output-and-error-shape)
- [Control plane from code](#control-plane-from-code)

Database commands live in the `makers` CLI (package `@edgeone/makers`) — the same CLI and login state (`~/.makers`) as `makers dev`, `makers deploy`, and `makers env`. With it, creating a database, binding it to a project, and running SQL can all be done from a conversation instead of the console.

## Install and check

```bash
npm install -g @edgeone/makers@1.0.2   # internal builds: tnpm install -g @tencent/makers@1.0.2
makers login                          # opens the browser, then pick a workspace
makers db --help                      # must list create, sql, bind, …
```

- Requires Node.js 20 or newer.
- Every Skill in this repository targets `1.0.2`, which includes the database commands. Do not trust the version number alone: run `makers db --help` and require `create`, `sql`, and `bind` to be listed. If they are missing, the installed package is older — install the version above and check again; if that upgrade is unavailable, say so and use the console steps in [setup.md](makers-database-setup.md) instead.
- Sign in once with `makers login` (or `makers login -t <token>`). Cloud API credentials can be stored next to the token with `makers login --secret-id <id> --secret-key <key>`; project, deployment, and database commands accept them, `makers workspace` does not.

## Rules for agents

> 🔒 **IRON RULE — pass `--json` on every `db` command run by an agent.** The result is one JSON line on stdout and errors are one JSON line on stderr with a non-zero exit code. Never parse the human-readable tables.
>
> 🔒 **IRON RULE — `db credential` output never reaches the chat.** With `--json` it prints the private key `sk_…` in plain text on stdout (plus a one-line warning on stderr); without `--json` the key is masked — a terminal asks before revealing it. Redirect it straight into `.env.local` (or a file outside Git) and report only that the file was written.
>
> 🔒 **IRON RULE — destructive commands run only after the user agrees in chat.** `delete`, `unbind`, `rotate`, and an alias-changing `rebind` are irreversible or break running code. Without a terminal — which is always the case for an agent — they also require `--yes`.
>
> ⛔ **`--all` is not yours to add.** It confirms an `UPDATE` or `DELETE` without `WHERE`, which changes every row. Ask the user first. The check is lexical: `TRUNCATE`, `DROP TABLE`, and statements inside `DO $$ … $$` are not caught and run without `--all`, and `WITH … AS (DELETE … RETURNING …)` passes the check too (the gateway currently rejects it with HTTP 566). Read the SQL yourself before running it, whatever flags it carries.

## Command reference

`<db>` is always a **database ID** (`makers-xxxxxxxx`); names are not looked up — find the ID with `makers db list --json`.

| Command | What it does |
|---------|--------------|
| `makers db create <name> --database-region <region> [--project-id <id>] [--alias <ALIAS>] [--display-name <text>]` | Create a database. Region is `ap-guangzhou` or `ap-singapore` and cannot change. With `--project-id` the database is bound once it is ready; the binding uses `--alias` when given, otherwise the default `MY_PG`. |
| `makers db list [--page-number <n>] [--page-size <1-100>]` | Every database in the workspace (all of them unless a page is given). |
| `makers db list --project-id <id>` | The databases a project uses, with the variable names each binding injects. |
| `makers db detail <db>` | Status, region, storage usage, and Data API URL of one database. |
| `makers db quota` | The workspace's database quota. |
| `makers db tables <db>` | The tables and other objects in a database (read-only). |
| `makers db sql <db> -c "<sql>"` or `-f <file>` | Run SQL as the database owner. Exactly one of `-c` / `-f`; `--all` confirms unfiltered `UPDATE` / `DELETE`; `--parameters '<json array>'` only with a single statement. |
| `makers db bind <db> [--alias <ALIAS>] [--project-id <id>]` | Bind a ready database to a project. The alias is the variable prefix (`MY_PG` by default) and must be unique within the project. |
| `makers db bindings <db>` | The projects a database is bound to. |
| `makers db rebind <db> --alias <NEW_ALIAS> [--project-id <id>] [--yes]` | Change the alias of an existing binding. |
| `makers db unbind <db> [--project-id <id>] [--yes]` | Remove a binding. |
| `makers db credential <db>` | Show the Data API URL and keys. |
| `makers db delete <db> [--yes]` | Delete the database and all its data. |
| `makers db rotate <db> --credential-type <PUBLISHABLE_KEY\|SECRET_KEY\|ALL> [--yes]` | Replace the keys; the old ones stop working immediately. |
| `makers api <Action> --data '<json>' [--json] [--dry-run]` | Send any database Action directly, for fields no command exposes. `makers api --list` shows the known Actions. |

Limits of `db sql`: the CLI waits up to 15 seconds per request and never retries (`Request timed out after 15000ms.`); results are cut at 200 rows with `Truncated: true`; statements the gateway does not accept — every `WITH …` query and `pg_sleep()` among them — fail with HTTP 566 (see the error table). `--parameters` applies to a single statement only.

## Workflows

**1. Create a database.** The name must start with a lowercase letter and contain only lowercase letters, digits, and `_` (31 characters at most, no reserved words). Check room first: a Free workspace holds 2 databases (`makers db quota --json` shows `Limit` and `Used`).

```bash
makers db create notes --database-region ap-singapore --json
makers db detail <db> --json        # repeat until Status is READY
```

A database can be bound only when its status is `READY`, so do not run `bind` or `sql` against one that is still being created.

**2. Create the schema.** New tables are not reachable by anonymous or logged-in users until you grant them.

```bash
makers db sql <db> -c "CREATE TABLE IF NOT EXISTS public.notes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), body text NOT NULL)" --json
```

**3. Bind the project.** In a directory linked with `makers link`, the project is read from `.edgeone/project.json`; otherwise pass `--project-id`.

```bash
makers db bind <db> --alias MY_PG --json
```

The binding adds `MY_PG_URL`, `MY_PG_PUBLISHABLE_KEY`, and `MY_PG_SECRET_KEY` to the project, and the platform adds `NEXT_PUBLIC_MY_PG_URL` and `NEXT_PUBLIC_MY_PG_PUBLISHABLE_KEY` for the frontend (never the secret key). They reach the running project on its next deployment — redeploy afterwards. Locally, `makers env pull` (or starting `makers dev`) writes all five into `.env`.

**4. Apply a migration file.** Statements run one by one, in order, with no transaction around them.

```bash
makers db sql <db> -f db/migrations/0001_init.sql --json
```

If a statement fails, the command stops and reports how many statements already ran; earlier statements are **not** rolled back. Migration files must therefore be safe to run twice — see [migrations.md](makers-database-migrations.md).

**5. Inspect and verify.**

```bash
makers db list --json
makers db tables <db> --json
makers db sql <db> -c "SELECT count(*) AS n FROM public.notes" --json
makers db list --project-id <project-id> --json
```

**6. Write local variables without exposing the key.** In a directory linked with `makers link`, run `makers env pull --json`: it writes every project variable to `.env`, the private key included, without printing anything. The command below is for a directory that is not linked.

```bash
makers db credential <db> --json \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const c=JSON.parse(s);require("fs").appendFileSync(".env.local",`MY_PG_URL=${c.DataApiUrl}\nMY_PG_PUBLISHABLE_KEY=${c.PublishableKey}\nMY_PG_SECRET_KEY=${c.SecretKey}\n`)})'
```

Check that `.env` or `.env.local` is ignored by Git before running either, and never print these files. The only valid `--scope` is `authenticator`.

**7. Changes that need the user's agreement.** State exactly what will happen, wait for a yes, then add `--yes`.

```bash
makers db rebind <db> --alias NOTES_PG --yes --json   # code reading MY_PG_* breaks after the next deploy
makers db unbind <db> --yes --json                    # the variables disappear on the next deploy
makers db rotate <db> --credential-type SECRET_KEY --yes --json   # bound projects cannot connect until redeployed
makers db delete <db> --yes --json                    # all data is lost; bindings are removed
```

`bind` on a database that is already bound fails with `ALREADY_BOUND` — use `rebind` to change its alias. `rebind` and `unbind` on a database that is not bound fail with `NOT_BOUND` — use `bind`.

## Output and error shape

- Successful `--json` output is the platform response as one line: an object for single records (`DatabaseId`, `Name`, `Status`, `Region`, `DataApiUrl`, …) and an object with an `items` array for lists.
- A single-statement `db sql` returns `{DatabaseId, Scope, Command, RowCount, Rows, Truncated, Results}` where `Rows` and `Results` are **JSON strings, not arrays** — parse them once more. Aggregate values such as `count(*)` arrive as strings (`"n":"3"`). A multi-statement run returns `{"results":[…],"executed":n,"total":n}`, whose items have the same shape.

  ```js
  const out = JSON.parse(stdout);
  const rows = JSON.parse(out.Rows);                         // single statement
  const first = JSON.parse(out.results[0].Rows);             // multi-statement
  ```

- Errors go to stderr as `{"error":{"category","code","message","requestId","httpStatus"}}` and set a non-zero exit code. Usage errors (wrong flags, unreadable file) exit with code 2. A few argument errors carry no `code` (for example a missing `--database-region`), so match on `category` and `message` as well.

| `error.code` | Meaning | Fix |
|--------------|---------|-----|
| `WORKSPACE_REQUIRED` | Not signed in, or no workspace selected | `makers login`, then `makers workspace use <id>` |
| `FILTER_REQUIRED` | `UPDATE` / `DELETE` without `WHERE` | Add a `WHERE` clause, or get the user's agreement and pass `--all` |
| `CONFIRMATION_REQUIRED` | A destructive command ran without `--yes` | Confirm with the user, then add `--yes` |
| `PROJECT_REQUIRED` | No `--project-id` and the directory is not linked | Run `makers link`, or pass `--project-id` |
| `ALREADY_BOUND` | `bind` on an existing binding | Use `rebind` to change the alias |
| `NOT_BOUND` | `rebind` / `unbind` on a database that is not bound to the project | Use `bind` |
| `SQL_SOURCE_CONFLICT` / `SQL_SOURCE_REQUIRED` | Both or neither of `-c` and `-f` | Pass exactly one |
| `SQL_FILE_UNREADABLE` / `SQL_EMPTY` | The file cannot be read, or contains no statement | Check the path and contents |
| `SQL_PARAMETERS_MULTI` | `--parameters` with several statements | Run the statements separately |
| `StatementFailed` | A statement errored; the message says which one and how many ran before it | Read the PostgreSQL error in `message`; earlier statements were applied |
| `httpStatus: 566`, `code: null` | The gateway rejected the statement; seen with every `WITH …` query and with `pg_sleep()`. This is not a timeout | Rewrite without `WITH` (a subquery or a temporary table); do not retry the same text |
| `Request timed out after 15000ms.` | The CLI's own 15-second request limit; the statement is not retried | Run smaller statements; check whether the statement was applied before running it again |
| `InvalidParameter` with "reached its database limit" | The workspace has no free database slot (2 on the Free plan) | Delete an unused database with the user's agreement, or use an existing one |

## Control plane from code

`@edgeone/makers-sdk` exposes the same management operations through `makers.databases`. Its methods carry the Cloud API Action names: `CreateDatabase`, `DescribeDatabases`, `DescribeDatabaseDetail`, `DescribeDatabaseQuota`, `DeleteDatabase`, `RotateDatabaseCredential`, `RevealDatabaseCredential`, `ExecuteDatabaseStatement`, `DescribeDatabaseObjects`, `BindDatabase`, `UnbindDatabase`, `ModifyDatabaseBinding`, `DescribeProjectDatabases`, and `DescribeDatabaseBindings`.

- It only manages databases: creating, binding, inspecting, deleting, and running SQL as the owner. It has no Data API query client, so application code still reads and writes through `@edgeone/makers-pg` ([sdk.md](makers-database-sdk.md)).
- The agent rules above apply to it as well: `RevealDatabaseCredential` returns the private key, and `DeleteDatabase`, `UnbindDatabase`, `RotateDatabaseCredential`, and an alias-changing `ModifyDatabaseBinding` run only after the user agrees in chat.
- From a conversation, use the `makers db` commands: they are documented here and return the `--json` output described below. Use the SDK when a script or a CI job has to manage databases.
- For an Action that neither of them exposes, call the Cloud API directly with `makers api <Action>`. The database Actions are listed in the [Makers API database docs](https://cloud.tencent.com/document/product/1847/142029).
