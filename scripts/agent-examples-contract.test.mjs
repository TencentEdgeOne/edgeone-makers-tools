import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const directory = new URL('../skills/edgeone-makers-tools/references/makers-agents/references/node-frameworks/', import.meta.url);
const read = name => readFileSync(new URL(name, directory), 'utf8');

test('Claude session binding receives the adapter and keeps the conversation and cwd in order', async () => {
  const text = read('claude-sdk.md');
  const setup = text.match(/async function\* run\(sig\?: AbortSignal\): AsyncGenerator<string> \{\n([\s\S]*?)\n\s*const stream = query/);
  assert.ok(setup, 'Claude run setup is present');
  const adapter = { load() {} };
  const binding = { sessionId: 'session-1' };
  const store = { claudeSessionStore: () => adapter };
  const execute = new Function('store', 'conversationId', 'process', 'resolveClaudeSessionBinding', `return (async () => {${setup[1]}\nreturn sessionBinding;})();`);
  for (const activeStore of [store, null, {}]) {
    const result = await execute(activeStore, 'conversation-1', { cwd: () => '/project' }, async (...args) => {
      assert.deepEqual(args, [activeStore, activeStore === store ? adapter : undefined, 'conversation-1', '/project']);
      return binding;
    });
    assert.equal(result, binding);
  }
  assert.match(text, /allowedTools: edgeoneBundle\.allowedTools,\s+sessionStore,/);
});

function openaiGenerator() {
  const text = read('openai-agents.md');
  const match = text.match(/return createSSEResponse\(\s*async function\* \(\) \{([\s\S]*?)\n\s*\},\n\s*signal,/);
  assert.ok(match, 'OpenAI SSE generator is present');
  const body = match[1].replace('const err = e as Error;', 'const err = e;');
  return new Function('run', 'agent', 'message', 'signal', 'session', 'toSseEvent', 'sseEvent', `return (async function* () {${body}\n})();`);
}

async function collect({ events = [], signal, error } = {}) {
  const generator = openaiGenerator();
  const run = async () => ({
    async *toStream() {
      for (const event of events) yield event;
      if (error) throw error;
    },
  });
  const chunks = [];
  for await (const chunk of generator(run, {}, 'hello', signal, undefined, event => event, event => `data: ${JSON.stringify(event)}\n\n`)) chunks.push(chunk);
  return chunks;
}

test('OpenAI emits exactly one raw DONE marker on normal and empty completion', async () => {
  for (const events of [[], [{ event: 'ai_response', data: { content: 'hello' } }]]) {
    const chunks = await collect({ events });
    assert.equal(chunks.at(-1), 'data: [DONE]\n\n');
    assert.equal(chunks.filter(chunk => chunk === 'data: [DONE]\n\n').length, 1);
  }
});

test('OpenAI does not mark cancelled or failed generation as normal completion', async () => {
  for (const options of [{ signal: { aborted: true } }, { error: Object.assign(new Error('cancelled'), { name: 'AbortError' }) }, { error: new Error('failed') }]) {
    const chunks = await collect(options);
    assert.ok(!chunks.includes('data: [DONE]\n\n'));
    if (options.error?.message === 'failed') assert.match(chunks[0], /error_message/);
  }
});

test('legacy Claude session binding rejects non-UUID IDs instead of merging conversations', () => {
  const text = read('claude-sdk.md');
  const body = text.match(/function normalizeUuid\(id: string\): string \| null \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(body);
  const normalize = new Function('id', body);
  for (const id of ['', 'user-x', 'user-y', 'abc', '1234567890']) assert.equal(normalize(id), null);
  const id = 'AA12BB34-5678-1234-ABCD-0123456789AB';
  assert.equal(normalize(id), id.toLowerCase());
});

test('frontend chat examples send the messages array required by both server entries', () => {
  const claude = read('claude-sdk.md');
  const openai = read('openai-agents.md');
  const claudeBody = claude.match(/const chatResp = await fetch\('\/chat'[\s\S]*?body: JSON.stringify\(([\s\S]*?)\),/)?.[1];
  const openaiBody = openai.match(/export async function callChat[\s\S]*?body: JSON.stringify\(([\s\S]*?)\),/)?.[1];
  assert.ok(claudeBody && openaiBody);
  const payloads = [
    new Function('userInput', 'uploadedFiles', `return ${claudeBody};`)('hello', []),
    new Function('message', `return ${openaiBody};`)('hello'),
  ];
  for (const payload of payloads) {
    const message = [...(Array.isArray(payload.messages) ? payload.messages : [])].reverse()
      .find(item => item?.role === 'user' && typeof item?.content === 'string' && item.content.trim())?.content;
    assert.equal(message, 'hello');
    assert.ok(!Object.hasOwn(payload, 'message'));
  }
});
