# KV Storage

## Contents

- [How It Works](#how-it-works)
- [Use Cases](#use-cases)
- [Basic Concepts](#basic-concepts)
- [Prerequisites (MUST complete before using KV)](#prerequisites-must-complete-before-using-kv)
- [Core Concept: bound variable name is a Global Variable](#core-concept-bound-variable-name-is-a-global-variable)
- [API Reference](#api-reference)
- [Examples](#examples)
- [Common Errors](#common-errors)
- [Limits and Plan Quota](#limits-and-plan-quota)
- [Best Practices](#best-practices)
- [Local Development](#local-development)
- [Production Deployment](#production-deployment)

EdgeOne Makers KV is a key-value persistent storage deployed across multiple edge nodes. It follows eventual consistency (edge node caching up to **60 seconds**) and is suitable for small-scale data such as configurations, counters, and sessions.

> ⚠️ KV Storage is **only available in Edge Functions** — NOT supported in Node / Cloud Functions.

## How It Works

KV uses a **centralized storage + edge caching** architecture:

| Operation | Behavior |
|-----------|----------|
| Write | Writes to the nearest edge node and central storage in parallel. After the write completes, **the same node can immediately read the latest value**. |
| Read | Prefers the nearest edge node's cache (millisecond-level). On miss or expiry (max 60 seconds), fetches from central storage and refreshes the cache. |
| Update / Delete | Takes effect immediately on the current node. Other edge nodes may keep stale cache for up to 60 seconds. |

> A write updates only the cache of the node that handled the request. Other nodes may still read stale values for up to 60 seconds. If the business needs immediate global consistency, use Blob strong consistency — see [blob.md](makers-storage-blob.md).

## Use Cases

- **Counter**: store button or page click counts and update the key on each click.
- **Keystore**: store sensitive values that should not live in the repository, then read them at runtime.
- **Shopping cart**: keep simple per-user data across pages and devices, such as carts or simple orders.

## Basic Concepts

| Concept | Meaning |
|---------|---------|
| Account | The smallest unit for KV usage statistics and billing. One Makers account maps to one KV account, created after enabling KV in the console. |
| Namespace | The unit of data isolation. Each namespace is an independent database; data in different namespaces does not interfere. One account can create up to **10** namespaces. |
| Key-value pair | Each item has a **key** (unique identifier) and a **value**. |
| Variable name | The runtime name defined when a namespace is bound to a project. Bind the namespace to a Makers project **before** using its data. Binding is **many-to-many**; different variable names distinguish multiple bindings. |

The namespace name (for example `my-kv-store`) is **not** the name used in code. Code uses the **variable name** chosen at bind time (for example `my_kv`).

## Prerequisites (MUST complete before using KV)

**You must enable KV Storage in the EdgeOne Makers console before writing any code.**

Console:
- China site: [EdgeOne Makers console](https://console.cloud.tencent.com/edgeone/pages)
- Global site: [EdgeOne Makers](https://pages.edgeone.ai)

### Step 1 — Enable KV Storage

1. Log in to the console and switch to the **"Storage - KV"** / **"KV Storage"** page
2. Click **"Apply Now"** to activate

### Step 2 — Create a Namespace

1. On the "KV Storage" page, click **"Create Namespace"**
2. Enter a name (e.g. `my-kv-store`)
3. Wait for creation to complete, then confirm it appears in the namespace list

### Step 3 — Add a Record (optional)

1. Open the namespace details
2. Click **"Create Record"**
3. After creation, confirm the record appears in the list

API reads and writes work after the namespace is bound; console records are optional.

### Step 4 — Bind Namespace to Project

Namespace and project binding can be done from either **"KV Storage"** or the project. Binding is many-to-many; set a **variable name** for each binding.

**Option A — From KV Storage:**
1. Open the namespace → **"Associated Projects"** / **"Bind Project"** tab
2. Click **"Bind Project"**
3. Select the project and set the **variable name** (e.g. `my_kv`)

**Option B — From Project settings:**
1. Open project details → **"KV Storage"**
2. Click **"Bind Namespace"**
3. Select the namespace and set the **variable name** (e.g. `my_kv`)

> After binding, the **variable name** is available in Edge Function code. Different bindings can use different variable names.

---

## Core Concept: bound variable name is a Global Variable

> ⚠️ **CRITICAL**: After binding, the variable name is accessed as a **global variable** in Edge Functions — it is **NOT** on `context.env`. The official docs call this the runtime variable name; the official examples still call `my_kv.get(...)` directly.

```javascript
// ❌ WRONG — KV is NOT in context.env
export async function onRequest(context) {
  const KV = context.env.KV;
  await KV.get('key');
}

// ✅ CORRECT — my_kv is the bound variable name, used as a global
export async function onRequest(context) {
  const value = await my_kv.get('key');
}
```

---

## API Reference

All methods are called on the bound variable (e.g. `my_kv`). Official docs also show the same methods on a generic `kv` variable.

### put — Write data

```typescript
put(key: string, value: string | ArrayBuffer | ArrayBufferView | ReadableStream): Promise<void>
```

- `key`: ≤ 512 B; **only numbers, letters, and underscores**
- `value`: ≤ **1 MB**
- Returns `Promise<void>` — always `await` to confirm the write succeeded

```javascript
await my_kv.put(key, value);
await my_kv.put('count', '100');
await my_kv.put('user_1', JSON.stringify({ name: 'Alice' }));
```

### get — Read data

```typescript
get(key: string, object?: { type: string }): Promise<string | object | ArrayBuffer | ReadableStream | null>
```

- `type` defaults to `text`
- `text`: return value as `String`
- `json`: deserialize JSON into an `Object`
- `arrayBuffer`: return binary value as `ArrayBuffer`
- `stream`: return `ReadableStream`, typically for larger values
- Returns `null` if the key does not exist **or the value is empty**

Both of these forms are valid:

```javascript
const count = await my_kv.get('count');                 // '100' (string)
const user  = await my_kv.get('user_1', 'json');        // { name: 'Alice' }
const same  = await my_kv.get('user_1', { type: 'json' });
const buf   = await my_kv.get('file_1', 'arrayBuffer');
```

### delete — Remove data

```typescript
delete(key: string): Promise<void>
```

```javascript
await my_kv.delete('count');
```

### list — Enumerate keys

```typescript
list({ prefix?: string, limit?: number, cursor?: string }): Promise<ListResult>
```

- `prefix`: filter keys by prefix; empty means lexicographical order
- `limit`: max keys per page; default **256**, maximum **256**
- `cursor`: start traversal from this key; empty by default

```typescript
class ListResult {
  complete: boolean;   // true when listing is finished
  cursor: string;      // first key of the next page; null when complete
  keys: Array<ListKey>;
}

class ListKey {
  key: string;
}
```

**Single page:**
```javascript
const result = await my_kv.list({ prefix: 'user_', limit: 10, cursor: 'user_1' });
// result.keys → [{ key: 'user_123' }, { key: 'user_456' }]
```

**Paginate through all keys:**
```javascript
let result;
let cursor;
do {
  result = await my_kv.list({ prefix: 'user_', limit: 256, cursor });
  cursor = result.cursor;
} while (result && !result.complete);
```

---

## Examples

### Page view counter

```javascript
// edge-functions/api/counter.js

export async function onRequest({ request, params, env }) {
  // my_kv is the bound variable name — NOT context.env.my_kv
  let count = await my_kv.get('count');
  count = Number(count) + 1;
  await my_kv.put('count', String(count));

  return new Response(JSON.stringify({ views: count }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
```

### CRUD with KV

```javascript
// edge-functions/api/users/[id].js

export async function onRequestGet({ params }) {
  const user = await my_kv.get(`user_${params.id}`, 'json');
  if (!user) {
    return new Response(JSON.stringify({ error: 'Not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return new Response(JSON.stringify(user), {
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function onRequestPost({ params, request }) {
  const data = await request.json();
  await my_kv.put(`user_${params.id}`, JSON.stringify(data));
  return new Response(JSON.stringify({ success: true }), {
    status: 201,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function onRequestDelete({ params }) {
  await my_kv.delete(`user_${params.id}`);
  return new Response(JSON.stringify({ success: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
```

### List all keys with prefix

```javascript
// edge-functions/api/users.js

export async function onRequestGet() {
  const users = [];
  let result;
  let cursor;

  do {
    result = await my_kv.list({ prefix: 'user_', limit: 256, cursor });
    const fetched = await Promise.all(
      result.keys.map(k => my_kv.get(k.key, 'json'))
    );
    users.push(...fetched.filter(Boolean));
    cursor = result.cursor;
  } while (result && !result.complete);

  return new Response(JSON.stringify({ users }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
```

---

## Common Errors

| Symptom | Cause | Fix |
|---------|-------|-----|
| `ReferenceError: my_kv is not defined` | KV not enabled or namespace not bound | Enable KV in console → create namespace → bind to project and set the variable name |
| Accessing `context.env.KV` returns `undefined` | The bound name is a **global variable**, not on `context.env` | Use `my_kv.get(...)` directly |
| `get()` returns a Promise object, not the value | Missing `await` | Always `await` KV operations |
| `list` items have no `.name` | Official `ListKey` field is `key` | Read `item.key`, not `item.name` |
| Write fails or key is rejected | Key contains `:`, `-`, or other symbols; or value exceeds 1 MB | Use only numbers, letters, underscores; keep values ≤ 1 MB |
| KV works in production but fails locally | Project not linked | Run `makers link`, or `makers dev -n <project-name>` |
| KV not available in Node Functions | KV only works in Edge Functions | Move KV logic to Edge Functions, or use EdgeOne Makers PostgreSQL (the `makers-database` Skill) or an external database in Node Functions |

---

## Limits and Plan Quota

| Resource | Limit |
|----------|-------|
| Key length | ≤ 512 B |
| Key charset | numbers, letters, underscores only |
| Value size | ≤ 1 MB |
| Namespaces per account | 10 |
| Consistency | Eventual; other nodes may be stale for up to 60 s |
| List results per call | default 256, max 256 |
| Supported runtime | Edge Functions only |

| Package | Reads | Writes / Deletes / Lists | Storage |
|---------|-------|--------------------------|---------|
| Free edition | 1,000,000 / month | 10,000 / month | 1 GB |
| Professional | 1,000,000 / month (ticket to expand) | 10,000 / month (ticket to expand) | 4 GB (ticket to expand) |
| Business | Customized on demand | Customized on demand | Customized on demand |

KV is currently free of charge and served according to the quotas above.

---

## Best Practices

1. **Use legal key prefixes** to organize data: `user_123`, `cart_456`, `config_theme`
2. **Handle null** — `get()` returns `null` for missing keys and empty values
3. **Batch reads** with `Promise.all()` after `list()` instead of sequential awaits
4. **Always wrap writes in try/catch** for error handling
5. **Serialize objects** — use `JSON.stringify()` for `put()` and `'json'` or `{ type: 'json' }` for `get()`
6. **Do not treat KV as globally strongly consistent** — same-node reads see the write immediately; other nodes may lag up to 60 seconds

---

## Local Development

```bash
# 1. Link to a remote project (required for KV access)
makers link

# 2. Start dev server
makers dev

# 3. Test
curl http://localhost:8088/api/counter
```

`makers dev -n <project-name>` can link and start in one step when the project name is already confirmed.

## Production Deployment

1. Enable KV Storage in the console
2. Create a namespace
3. Bind it to the project (set the variable name)
4. Deploy: replace `<platform>` using [makers-cli platform attribution](makers-cli.md#deployment-platform-attribution), verify the CLI exposes the flag, and use `skill-unknown` if the host is unknown.
   ```bash
   makers deploy --platform <platform>
   ```
