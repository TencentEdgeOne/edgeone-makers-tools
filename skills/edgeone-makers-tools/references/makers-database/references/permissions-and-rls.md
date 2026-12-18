# Permissions and row-level security (RLS)

## Contents

- [Access channels](#access-channels)
- [Identities](#identities)
- [Permission model](#permission-model)
- [User login and tokens](#user-login-and-tokens)
- [Recipe: only the owner can read and write](#recipe-only-the-owner-can-read-and-write)
- [Recipe: public read-only table](#recipe-public-read-only-table)
- [Recipe: server-only table](#recipe-server-only-table)
- [Security checklist](#security-checklist)

## Access channels

| Channel | Used by | Purpose | Permissions |
|---------|---------|---------|-------------|
| **Managed SQL** | Console SQL editor, control-plane API (`ExecuteDatabaseStatement`) | Create or alter tables, grant privileges, configure RLS, query data | Database **owner** — grants and RLS do not apply |
| **Data API** | Apps (Cloud Functions, browser) | Read and write business data | Anonymous and logged-in users are limited by table grants and RLS; the server private key bypasses RLS |

The Data API has no `postgres://` address. It exposes only tables and functions in the `public` schema; tables in the `private` schema are reachable through managed SQL only.

## Identities

The Data API decides who is calling from the credential in the request.

| Identity | Credential | Database role | Can reach |
|----------|------------|---------------|-----------|
| Anonymous user | Public key (`pk_…`) | `anon` | Tables granted to `anon`, limited by RLS |
| Logged-in user | Public key + user token | `authenticated` | Tables granted to `authenticated`, limited by RLS; `auth.uid()` returns the user ID |
| Server | Private key (`sk_…`) | `service_role` | Every table in `public`; RLS does not apply |

## Permission model

A Data API request must pass two layers.

1. **Table grant (`GRANT`)** — whether an identity may `SELECT`, `INSERT`, `UPDATE`, or `DELETE` on the table. **A new table is granted to nobody**: neither anonymous nor logged-in users can touch it until you grant it.
2. **Row-level security (RLS)** — on a granted table, which rows that identity may touch. Once RLS is enabled, a request that matches no policy is rejected.

| Table state | Result for anonymous / logged-in users |
|-------------|----------------------------------------|
| Not granted | Permission error (`42501`) |
| Granted, RLS off | Read and write **every row** — anyone holding the public key |
| Granted, RLS on, no policy | `SELECT` returns an empty array (HTTP 200); `UPDATE` / `DELETE` silently affect 0 rows (HTTP 200); `INSERT` returns `42501` |
| Granted, RLS on, with policy | Only the rows the policy allows |

> 🔒 **Always enable RLS and add a policy on every table granted to `anon` or `authenticated`.** A granted table without RLS is fully open to anyone with the publishable key.

Grant both roles when a table serves anonymous and logged-in users alike. A logged-in request that carries only an `anon` grant fails with `42501`.

## User login and tokens

The platform provides no sign-up or sign-in service. To isolate rows per user:

1. The app verifies the account itself (for example with an email and password checked in a Cloud Function that uses the private key).
2. The server mints a user token with a private-key client: `adminDb.accessToken({ sub: user.id })`. `sub` must be a **UUID** and the token lives at most 24 hours (default 1 hour).
3. The browser sends the token as `Authorization: Bearer <token>`.
4. The server builds a publishable-key client with that header and forwards the query. Inside PostgreSQL, `auth.uid()` returns the user ID, and the RLS policies filter the rows.

```javascript
import { createClient } from "@edgeone/makers-pg";

export async function onRequest({ request, env }) {
  const auth = request.headers.get("Authorization");
  if (!auth) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = createClient(env.MY_PG_URL, env.MY_PG_PUBLISHABLE_KEY, {
    headers: { Authorization: auth },
  });
  const { data, error } = await db.from("todos").select("*");
  if (error) {
    const status = error.status === 401 ? 401 : 400;
    return Response.json({ error: error.message }, { status });
  }
  return Response.json(data); // only the rows that belong to this user
}
```

## Recipe: only the owner can read and write

A `todos` table where a logged-in user sees and changes only their own rows.

```sql
CREATE TABLE public.todos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL,
  done boolean NOT NULL DEFAULT false
);

GRANT USAGE ON SCHEMA public TO "authenticated";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.todos TO "authenticated";

ALTER TABLE public.todos ENABLE ROW LEVEL SECURITY;
CREATE POLICY todos_owner ON public.todos
  FOR ALL TO "authenticated"
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
```

`USING` filters the rows that can be read, updated, or deleted; `WITH CHECK` rejects inserts and updates that would place a row under another user.

## Recipe: public read-only table

A product catalog that anyone can read. Writes happen on the server with the private key.

```sql
CREATE TABLE public.products (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  price numeric(10, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT USAGE ON SCHEMA public TO "anon", "authenticated";
GRANT SELECT ON TABLE public.products TO "anon", "authenticated";

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY products_public_read ON public.products
  FOR SELECT TO "anon", "authenticated" USING (true);
```

Both roles are granted so that a logged-in user's request (which runs as `authenticated`) is not rejected with `42501`.

## Recipe: server-only table

For data that only the server may reach through the Data API — password hashes, secrets, internal state:

- Create the table in the **`public`** schema.
- Enable RLS and **do not grant** it to `anon` or `authenticated`.

Only the private key can then read it. Do not move such a table to `private`: the Data API cannot reach `private` at all, so the server would lose access too.

## Security checklist

- [ ] The private key (`sk_…`) appears only in Cloud Functions and `.env.local` — never in browser code, a public bundle, or a commit.
- [ ] No request combines the private key with a user token (`403 API_KEY_FORBIDDEN`).
- [ ] Every table granted to `anon` or `authenticated` has RLS enabled **and** at least one policy.
- [ ] Tables that serve both anonymous and logged-in users are granted to both roles.
- [ ] User tokens are minted on the server with a UUID `sub` and a lifetime of at most 24 hours.
- [ ] If a private key may have leaked: 「重置私钥」 in the console, then redeploy every bound project.
