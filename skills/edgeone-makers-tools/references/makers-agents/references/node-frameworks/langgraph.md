# LangGraph (Node)

## Contents

- [Dependencies](#dependencies)
- [When to Pick LangGraph](#when-to-pick-langgraph)
- [Core Pattern](#core-pattern)
- [Memory](#memory)
- [Stream Modes](#stream-modes)
- [Human-in-the-Loop](#human-in-the-loop)
- [Review Checklist](#review-checklist)

> Use when: fine-grained graph orchestration, custom node/edge control, human-in-the-loop (interrupt/resume), persistent thread state.
> Core pattern: `StateGraph` + `compile({ checkpointer, store })` + `graph.stream()` → SSE.

---

## Dependencies

Required packages: `@langchain/langgraph@^1.4.14`, `@langchain/openai@1.5.8`, `@langchain/core@^1.2.9`, `zod@^4.3.6`. Prepare them outside this plugin using official package documentation.

> `@langchain/openai` is held at 1.5.8 rather than the registry's latest, and the exact pin is deliberate: 1.5.9 raised its engine floor to Node 22 while the sandbox runs Node 20. npm reports that as a warning and installs anyway, so nothing fails until the package does. Holding it there also keeps the transitive `openai` on the 6 line — a bare `@langchain/openai` resolves to 1.5.11, which pulls `openai` 7 and brings the same Node 22 claim in through the back door.

> Unlike the `deepagents` line, `langsmith` does not belong here. It is an ordinary dependency of `@langchain/core`, not a peer, so npm installs it and the runtime resolves it without the app declaring it.

`edgeone.json`:
```json
{
  "agents": {
    "framework": "langgraph"
  }
}
```

> All `@langchain/*` packages are **auto-externalized** by the CLI — no manual `externalNodeModules` config needed.

---

## When to Pick LangGraph

✅ Good fit:
- Need fine-grained control over execution flow (nodes, edges, conditional routing)
- Human-in-the-loop workflows (`interrupt` / `resume`)
- Need persistent thread state (`langgraphCheckpointer`) + long-term KV (`langgraphStore`)
- Complex multi-node pipelines with subgraphs

❌ Not a fit:
- Simple single-agent tasks → use DeepAgents (higher-level, less boilerplate)
- Need a sandbox to run code → Route B (Claude Agent SDK)
- Multi-agent handoff → Route C (OpenAI Agents SDK)

---

## Core Pattern

### 1. Model initialization

```typescript
import { ChatOpenAI } from '@langchain/openai';

const MODEL_NAME = '@makers/deepseek-v4-flash';

let _model: ChatOpenAI | null = null;
function getModel(env: Record<string, string>): ChatOpenAI {
  if (_model) return _model;
  _model = new ChatOpenAI({
    model: MODEL_NAME,
    apiKey: env.AI_GATEWAY_API_KEY,
    configuration: { baseURL: env.AI_GATEWAY_BASE_URL },
    temperature: 0,
    timeout: 300_000,
  });
  return _model;
}
```

### 2. Graph construction

```typescript
import { StateGraph, MessagesAnnotation, START, END } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';

function buildGraph(model: any, tools: any[], checkpointer: any, store: any) {
  const modelWithTools = model.bindTools(tools);
  const toolNode = new ToolNode(tools);

  async function agentNode(state: typeof MessagesAnnotation.State) {
    return { messages: [await modelWithTools.invoke(state.messages)] };
  }

  function shouldContinue(state: typeof MessagesAnnotation.State): 'tools' | '__end__' {
    const last = state.messages[state.messages.length - 1] as any;
    return (last.tool_calls?.length) ? 'tools' : '__end__';
  }

  return new StateGraph(MessagesAnnotation)
    .addNode('agent', agentNode)
    .addNode('tools', toolNode)
    .addEdge(START, 'agent')
    .addConditionalEdges('agent', shouldContinue)
    .addEdge('tools', 'agent')
    .compile({
      checkpointer,   // ⭐ context.store.langgraphCheckpointer
      store,          // ⭐ context.store.langgraphStore
    });
}
```

### 3. Streaming SSE

```typescript
async function* eventStream(graph: any, message: string, conversationId: string, signal?: AbortSignal) {
  try {
    const stream = await graph.stream(
      { messages: [{ role: 'user', content: message }] },
      { streamMode: 'messages', signal, configurable: { thread_id: conversationId } },
    );
    for await (const chunk of stream) {
      if (signal?.aborted) break;
      const [msg] = chunk;
      if (msg.tool_call_chunks?.length) {
        for (const tc of msg.tool_call_chunks) {
          if (tc.name) yield sseEvent({ type: 'tool_call', name: tc.name });
        }
      } else if (msg.type === 'tool') {
        yield sseEvent({ type: 'tool_result', name: msg.name, content: msg.text?.slice(0, 500) ?? '' });
      } else if (msg.text) {
        yield sseEvent({ type: 'ai_response', content: msg.text });
      }
    }
  } catch (e) {
    if ((e as Error).name !== 'AbortError' && !signal?.aborted) {
      yield sseEvent({ type: 'error_message', content: (e as Error).message });
    }
  }
  yield 'data: [DONE]\n\n';
}
```

### 4. onRequest entry

```typescript
export async function onRequest(context: any) {
  const { request, env, conversation_id: conversationId, store } = context;

  // `messages` and nothing else — the one body a chat UI sends, and the one the
  // preview probe exercises. See platform/conversation-id.md: a handler that
  // also accepts a singular `message` has a second branch no client reaches,
  // and a mistake in it ships answering every real request 400.
  //
  // Only the newest turn is forwarded, because the checkpointer below already
  // holds this thread's history — replaying the whole array would append what
  // is already stored and grow the prompt by a copy of itself every turn.
  const messages = Array.isArray(request?.body?.messages) ? request.body.messages : [];
  const latest = [...messages].reverse().find(
    (m: any) => m?.role === 'user' && typeof m?.content === 'string' && m.content.trim(),
  );
  if (!latest) {
    return new Response(JSON.stringify({ error: "'messages' is required" }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const message = latest.content;

  const signal = request?.signal as AbortSignal | undefined;
  const model = await getModel(env);

  // ⭐ Must use toLangChainTools to get real StructuredTool instances
  const { tool } = await import('@langchain/core/tools');
  const tools = context.tools.toLangChainTools(tool);

  // ⭐ LangGraph adapters (direct properties)
  const checkpointer = store.langgraphCheckpointer;
  const lgStore = store.langgraphStore;

  const graph = buildGraph(model, tools, checkpointer, lgStore);
  return createSSEResponse((sig) => eventStream(graph, message, conversationId, sig), signal);
}
```

---

## Memory

```typescript
// Direct properties on context.store (not methods)
const checkpointer = context.store.langgraphCheckpointer;  // short-term thread state
const lgStore = context.store.langgraphStore;              // long-term KV

// Use conversation_id as thread_id
await graph.invoke(input, { configurable: { thread_id: context.conversation_id } });
```

> ⚠️ `langgraphStore.search` does NOT perform vector retrieval — `score` is always `undefined`.

---

## Stream Modes

- `'messages'`: token-level stream (most common, ideal for SSE)
- `'updates'`: node-level stream (one emission per node completion)
- `'values'`: full state at every step (useful for debugging)

---

## Human-in-the-Loop

LangGraph supports `interrupt` / `resume` for human-in-the-loop flows. When `interrupt()` is called inside a node, the graph pauses and raises `GraphInterrupt`. The runtime handles this gracefully (not treated as an error).

### Cross-process recovery (why it works)

Checkpoints are persisted to the platform Blob via `context.store.langgraphCheckpointer` — **not** process memory. The checkpointer reads with strong consistency on every `getTuple`, so the state survives a process restart / instance replacement:

```
start (interrupt() 落盘 checkpoint)
  → process killed / instance recycled
  → new process, same makers-conversation-id
  → action:resume / graph.invoke(Command({ resume }), { configurable: { thread_id } })
    → state restored from Blob, continues from the checkpoint
```

The checkpoint key is `langgraph_checkpoints/{thread_id}/...` where `thread_id = conversation_id`. Any instance handling the same `makers-conversation-id` reads the same keys.

### Resuming a paused thread

```typescript
// Resume an interrupted thread from a new request / new process
await graph.invoke(new Command({ resume: userAnswer }), {
  configurable: { thread_id: context.conversation_id },
});
```

### Cleaning up — `deleteThread`

Deleting a conversation via `store.deleteConversation(conversationId)` cascades to LangGraph checkpoints through `deleteThread`:

```typescript
const checkpointer = context.store.langgraphCheckpointer;
await checkpointer.deleteThread(conversationId);   // removes langgraph_checkpoints/<thread>/...
```

### Corrupt checkpoint semantics — `MemoryCorruptError`

If the persisted checkpoint JSON cannot be parsed, the runtime throws `MemoryCorruptError` instead of silently treating the thread as missing. Catch it and map to a stable error (e.g. `AGENT_STATE_CORRUPT`, HTTP 409); do not fall back to starting a brand-new run over corrupt data.

---

## Review Checklist

- [ ] `edgeone.json` has `agents.framework: "langgraph"`
- [ ] env from `context.env` — never `process.env`
- [ ] `context.store.langgraphCheckpointer` + `context.store.langgraphStore` used (direct properties)
- [ ] `thread_id` = `context.conversation_id` in `configurable`
- [ ] Signal forwarded and checked inside the loop
- [ ] Stream ends with `data: [DONE]\n\n`
- [ ] Graph compiled at module level or cached (not rebuilt per request)
- [ ] Corrupt checkpoints caught via `MemoryCorruptError` and mapped to a stable error, not silently restarted
- [ ] Conversation cleanup goes through `deleteConversation` (cascades `deleteThread`); no orphaned checkpoints
