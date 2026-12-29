# Limits and troubleshooting

## Contents

- [Quotas](#quotas)
- [Limits](#limits)
- [Symptoms and fixes](#symptoms-and-fixes)
- [Error codes](#error-codes)

## Quotas

PostgreSQL is free during Beta and quota-limited per workspace plan.

| Plan | Databases per workspace | Storage per database |
|------|------------------------|----------------------|
| Free (免费版) | 2 | 100 MB |
| Pro (专业版) | 2 by default — submit a ticket to add more | 8 GB by default — submit a ticket to expand |
| Business (商业版) | Custom | Custom |

## Limits

| Item | Limit |
|------|-------|
| Regions | 广州 (`ap-guangzhou`), 新加坡 (`ap-singapore`); fixed at creation |
| Data API scope | `public` schema only |
| Storage limit reached | Database becomes read-only; writes return `429 DATABASE_STORAGE_FULL` |
| Statement timeout — managed SQL | 15 s |
| Statement timeout — Data API | Anonymous 3 s; logged-in 8 s; server 30 s on Free, 120 s on Pro and Business |
| SQL editor | 10,000 characters per run, first 200 rows; no top-level `BEGIN` / `COMMIT` / `ROLLBACK`, `CREATE EXTENSION`, or `COPY` |
| User token | Default 1 hour, maximum 24 hours |
| Idle pause (Free only) | After 7 consecutive days without a database request the database is paused automatically |

## Symptoms and fixes

**The app returns an empty array or a permission error, but the console shows the data.**

The SQL editor runs as the owner and ignores grants and RLS; the app does not. Open 「表结构」 for the table and check whether the identity has a grant and, if RLS is enabled, a policy. 「数据浏览」 can switch between owner, anonymous, and logged-in identities to preview what each one sees.

**`env.MY_PG_URL` (or another binding variable) is undefined.**

Variables are injected on the project's **next deployment**. Redeploy after binding, unbinding, or changing the prefix. For local development, copy the variables into `.env.local`.

**A logged-in user gets `42501` on a table that anonymous users can read.**

The table is granted to `anon` only. Grant it to `authenticated` as well.

**`UPDATE` or `DELETE` succeeds but changes nothing.**

RLS hid the target rows from this identity, so 0 rows matched. Check the policy's `USING` clause and make sure the request carries the user token.

**The private key may have leaked.**

Database detail → 「⋯」 → 「重置私钥」. The old key stops working immediately; redeploy every bound project and update `.env.local`. The public key does not change.

**Writes return `429 DATABASE_STORAGE_FULL`.**

The database is read-only until space is freed. In the SQL editor, or with `makers db sql <db> -c "TRUNCATE public.<table>" --json`, run `TRUNCATE` or `DROP` **on its own** — not combined with other statements in the same run. `DELETE` only marks rows as deleted and does not free disk space immediately. Writes resume automatically within about 5 minutes of storage dropping below the limit.

**The database stopped answering after a quiet period (Free plan).**

A Free database with no request for 7 consecutive days is paused: the data is backed up, the original database is destroyed, and project bindings are kept. Click 「恢复数据库」 in the console to rebuild it from the backup; larger data takes longer. Pro and Business databases are never paused for inactivity.

**A deleted database needs to be restored.**

It cannot be. Deletion removes all data, invalidates both keys immediately, and unbinds every project.

## Error codes

| `error.code` | HTTP | Meaning |
|--------------|------|---------|
| `API_KEY_INVALID` / `JWT_INVALID` | 401 | Invalid or expired key or user token |
| `API_KEY_FORBIDDEN` | 403 | Publishable key used for a private-key operation, or private key combined with a user token |
| `42501` | 401 / 403 | Missing table grant, or a write that fails an RLS policy |
| `42P01` | 404 | Table does not exist in `public` |
| `PGRST116` | 406 | `single()` matched 0 or several rows; `maybeSingle()` matched several |
| `RATE_LIMITED` | 429 | Too many requests — retry later |
| `DATABASE_STORAGE_FULL` | 429 | Storage limit reached; database is read-only |
| `DATABASE_UNAVAILABLE` | 503 / network | Service temporarily unreachable |

The SDK also fails some calls locally before sending a request — `FILTER_REQUIRED`, `RESOURCE_NOT_EXPOSED`, and the `accessToken()` validation codes. The full table is in [sdk.md](makers-database-sdk.md#error-handling). Errors from the `makers db` CLI (`WORKSPACE_REQUIRED`, `CONFIRMATION_REQUIRED`, `ALREADY_BOUND`, `NOT_BOUND`, …) are listed in [cli.md](makers-database-cli.md#output-and-error-shape).
