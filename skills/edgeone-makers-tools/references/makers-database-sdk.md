# PostgreSQL SDK reference (`@edgeone/makers-pg`)

## Contents

- [Install](#install)
- [createClient](#createclient)
- [Querying](#querying)
- [Filtering](#filtering)
- [Writing data](#writing-data)
- [Calling SQL functions with rpc()](#calling-sql-functions-with-rpc)
- [Minting user tokens](#minting-user-tokens)
- [Error handling](#error-handling)
- [Runtimes without the SDK](#runtimes-without-the-sdk)

All examples assume the project binding prefix `MY_PG` and read the variables from `env` inside a Cloud Function.

## Install

```bash
npm install @edgeone/makers-pg
```

The package is a zero-dependency ES module that needs Node.js ≥ 18 or any runtime with a global `fetch`. TypeScript definitions are bundled.

## createClient

```typescript
createClient(url: string, key: string, options?: { headers?: Record<string, string> }): Client
```

| Parameter | Required | Description |
|-----------|----------|-------------|
| `url` | Yes | Data API address (`<PREFIX>_URL`). A trailing `/rest/v1` or slash is normalized. |
| `key` | Yes | Publishable key (`pk_…`) or private key (`sk_…`). |
| `options.headers` | No | Extra headers sent with every request. Set `Authorization` to act as a logged-in user. |

`createClient()` throws synchronously when `url` or `key` is missing. The key passed in decides the identity:

```javascript
import { createClient } from "@edgeone/makers-pg";

// Anonymous user — only tables granted to anon
const publicDb = createClient(env.MY_PG_URL, env.MY_PG_PUBLISHABLE_KEY);

// Logged-in user — publishable key + user token, constrained by RLS
const userDb = createClient(env.MY_PG_URL, env.MY_PG_PUBLISHABLE_KEY, {
  headers: { Authorization: `Bearer ${userToken}` },
});

// Server admin — bypasses RLS. Server-side only.
const adminDb = createClient(env.MY_PG_URL, env.MY_PG_SECRET_KEY);
```

> ⛔ Never pass `env.MY_PG_SECRET_KEY` together with a user `Authorization` header — the request fails with `403 API_KEY_FORBIDDEN`.

## Querying

Start every query with `db.from(table)`. `table` is a **bare table name** in the `public` schema.

```javascript
const { data, error } = await db
  .from("messages")
  .select("id, body, created_at, users(id, display_name)") // nested many-to-one relation by foreign key
  .eq("author_id", userId)
  .order("created_at", { ascending: false })
  .range(0, 19); // rows 1–20
```

| Method | Description |
|--------|-------------|
| `select(columns?)` | Column list; defaults to `*`. A foreign-key relation can be nested, e.g. `select("id, tags(name)")`. |
| `order(column, { ascending })` | Sort; ascending by default. Chain calls for multi-column sorts. |
| `limit(n)` | Return at most `n` rows. |
| `range(from, to)` | Zero-based inclusive pagination; `range(0, 19)` is the first 20 rows. Overrides `limit()` when both are set. |
| `single()` | Return exactly one row object in `data`; `PGRST116` when zero or several rows match. |
| `maybeSingle()` | Return one row object, or `{ data: null, error: null }` for zero rows; `PGRST116` for several rows. |

> `from("public.notes")`, `from("private.notes")`, and an empty name all fail locally with `RESOURCE_NOT_EXPOSED` — no request is sent. Tables in the `private` schema are not reachable through the Data API.

## Filtering

Filters chain after `from()` and combine with `AND`.

| Method | Matches |
|--------|---------|
| `eq(column, value)` | Equal |
| `neq(column, value)` | Not equal |
| `gt` / `gte` / `lt` / `lte` | Greater than, greater or equal, less than, less or equal |
| `like(column, pattern)` | Case-sensitive SQL `%` wildcard match |
| `ilike(column, pattern)` | Case-insensitive SQL `%` wildcard match |
| `is(column, value)` | `IS NULL`, `IS TRUE`, `IS FALSE` — pass `null`, `true`, or `false` |
| `in(column, values)` | Value is one of the array elements |

Use `is(column, null)` to test for `NULL`; `eq(column, null)` does not perform an `IS NULL` comparison. Values with spaces, dots, or `@` (such as emails) can be passed as they are.

## Writing data

```javascript
// Insert — chain .select() to get the new rows back
const { data: created, error: insertErr } = await db
  .from("messages")
  .insert({ body: "hello", author_id: userId })
  .select("id, body, created_at")
  .single();

// Upsert — merges on the primary key; returns rows by default
await db.from("messages").upsert({ id: messageId, author_id: userId, body: "updated" });

// Update and delete — always with at least one filter
await db.from("messages").update({ body: "edited" }).eq("id", messageId);
await db.from("messages").delete().eq("id", messageId);
```

| Method | Behavior |
|--------|----------|
| `insert(row \| rows)` | One object or an array. Every object in a bulk insert must have the same keys — fill missing fields with `null` — or the call returns `PGRST102`. |
| `update(patch)` | Requires at least one filter. Without one the SDK returns `FILTER_REQUIRED` locally and sends nothing, which prevents updating a whole table by accident. |
| `delete()` | Same rule as `update()`. |
| `upsert(row \| rows)` | Inserts when the primary key is absent, overwrites when present. Needs both `INSERT` and `UPDATE` grants. |

> `insert()`, `update()`, and `delete()` return `{ data: [] }` on success unless `.select()` is chained. Always check `error` first, then decide whether `data.length` matters.

## Calling SQL functions with rpc()

The Data API runs **one statement per request**. An atomic change across several tables belongs in a SQL function, called through `rpc()`:

```javascript
const { data, error } = await db.rpc("add_one", { n: 41 });
// data → [42]
```

- `name` is a bare function name in the `public` schema; schema-qualified or empty names fail locally with `RESOURCE_NOT_EXPOSED`.
- Keys in `args` match the SQL function's parameter names; `args` defaults to `{}`.
- `rpc()` resolves to `{ data, error }` directly and is not chainable.
- `data` is **always an array** — a function returning `int` yields `[42]`, not `42`.
- A function that the Data API cannot find returns `PGRST202`.

## Minting user tokens

The platform has no sign-up or sign-in service. The app verifies the account itself, then the server mints a short-lived token with a **private-key** client; the token makes `auth.uid()` return that user inside RLS policies.

```javascript
const { access_token, error } = await adminDb.accessToken({
  sub: user.id,           // required: user ID in UUID format
  role: "authenticated",  // optional, defaults to "authenticated" and is the only accepted role
  expires_in: 3600,       // optional: seconds, default 3600, maximum 86400
});
```

The token then travels as `Authorization: Bearer <token>` on a publishable-key client. For the full flow and the matching SQL, see [permissions-and-rls.md](makers-database-permissions-and-rls.md).

## Error handling

Queries, writes, `rpc()`, and `accessToken()` never reject on HTTP or network errors and never retry on their own. They resolve to `{ data, error }` (`{ access_token, error }` for tokens); on failure `error` is `{ message, code }` — in practice only these two fields are set, so branch on `error.code`. The HTTP column below is the status the gateway used, not a field to read.

| `error.code` | HTTP | Meaning | Fix |
|--------------|------|---------|-----|
| `API_KEY_INVALID` / `JWT_INVALID` | 401 | Key invalid or from another database; user token invalid or expired | Check the three variables after a redeploy; mint a fresh token. |
| `API_KEY_FORBIDDEN` | 403 | Key misuse: minting with a publishable key, or a private key sent with a user token | Use the right key for the identity. |
| `DATABASE_PERMISSION_DENIED` | 403 | Request denied by the database gateway | Check grants and RLS policies. |
| `42501` | 401 / 403 | Missing `GRANT` on the table, or a write that fails an RLS `WITH CHECK` policy | Grant the table to the role and add a policy. |
| `42P01` | 404 | Table does not exist in `public` | Create it; see [migrations.md](makers-database-migrations.md). |
| `PGRST102` | — | Bulk insert objects had different keys | Give every object the same keys. |
| `PGRST116` | 406 | `single()` matched 0 or several rows, or `maybeSingle()` matched several | Use `maybeSingle()` or a stricter filter. |
| `PGRST202` | — | `rpc()` function not found | Create the function in `public`. |
| `RATE_LIMITED` / `RATE_LIMIT_EXCEEDED` | 429 | Too many requests | Back off and retry. |
| `DATABASE_STORAGE_FULL` | 429 | Database is at its storage limit and turned read-only | Free space — see [limits-and-troubleshooting.md](makers-database-limits-and-troubleshooting.md). |
| `DATABASE_UNAVAILABLE` | 503 / network | Service unreachable or network failure | Retry later. |
| `FILTER_REQUIRED` | local | `update()` or `delete()` without a filter | Add a filter such as `.eq()`. |
| `RESOURCE_NOT_EXPOSED` | local / 404 | Schema-qualified, `private`, or empty table or function name | Use a bare `public` name. |
| `INVALID_CLAIM` / `INVALID_ROLE` / `MINT_SUB_INVALID` / `MINT_TTL_INVALID` / `TOKEN_MINT_FAILED` | local / server | `accessToken()` called without `sub`, with another role, with a non-UUID `sub`, with `expires_in` above 86400, or with a malformed mint response | Pass a UUID `sub`, keep `expires_in` at or below 86400, and leave `role` at `authenticated`. |

## Runtimes without the SDK

Go and Python Cloud Functions have no SDK package. Call the same Data API over HTTPS with `fetch`-style requests, following the PostgREST protocol the SDK implements: the key goes in the `apikey` header and as `Authorization: Bearer <key>`, and a user token replaces the bearer value while `apikey` keeps the publishable key. Use `@edgeone/makers-pg` as the reference implementation for request and response shapes.
