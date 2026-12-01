import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { createMcpServer, type McpCaller, type McpServer, type McpServerOptions } from '../src/main/mcp-server.js';
import { SHIM_SOURCE } from '../src/common/mcp-shim.js';

const skip = process.platform === 'win32';
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check: () => boolean, what: string, ms = 8000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) assert.fail(`timed out: ${what}`);
    await wait(20);
  }
}

interface Message { id?: unknown; method?: string; result?: Record<string, unknown>; error?: { code: number; message: string } }

class Client {
  child: ChildProcess;
  messages: Message[] = [];
  stderr = '';
  code: number | null | undefined;
  private next = 0;

  constructor(shim: string, socket: string) {
    this.child = spawn(process.execPath, [shim, socket], { stdio: ['pipe', 'pipe', 'pipe'] });
    let buffer = '';
    this.child.stdout!.on('data', (chunk) => {
      buffer += chunk;
      let end: number;
      while ((end = buffer.indexOf('\n')) !== -1) {
        this.messages.push(JSON.parse(buffer.slice(0, end)));
        buffer = buffer.slice(end + 1);
      }
    });
    this.child.stderr!.on('data', (chunk) => { this.stderr += chunk; });
    this.child.stdin!.on('error', () => {});
    this.child.on('close', (code) => { this.code = code; });
  }

  notify(method: string, params: object = {}): void {
    this.child.stdin!.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
  }

  async call(method: string, params: object = {}): Promise<Message> {
    const id = ++this.next;
    this.child.stdin!.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    await until(() => this.messages.some((m) => m.id === id) || this.code !== undefined, `${method} reply`);
    return this.messages.find((m) => m.id === id) ?? {};
  }

  async open(name = 'test'): Promise<Message> {
    const reply = await this.call('initialize', { protocolVersion: '2025-11-25', clientInfo: { name }, capabilities: {} });
    if (reply.result) this.notify('notifications/initialized');
    return reply;
  }
}

async function setup(t: TestContext, options: Partial<McpServerOptions> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'mt-'));
  const path = join(dir, 's');
  const shim = join(dir, 'shim.cjs');
  writeFileSync(shim, SHIM_SOURCE);
  const clients: Client[] = [];
  const make = () => createMcpServer({
    serverInfo: { name: 'MagicTerm', version: '1' },
    instructions: '',
    tools: [{ name: 'echo', title: '', description: '', inputSchema: { type: 'object' } }],
    callTool: async () => ({ text: 'hi' }),
    ...options,
  });
  const servers: McpServer[] = [];
  const start = async () => {
    const server = make();
    servers.push(server);
    await server.listen(path);
    return server;
  };
  t.after(async () => {
    for (const client of clients) client.child.kill('SIGKILL');
    for (const server of servers) server.close();
    await wait(50);
    rmSync(dir, { recursive: true, force: true });
  });
  return { path, shim, start, client: () => { const c = new Client(shim, path); clients.push(c); return c; } };
}

test('20 clients connect at once and list tools', { skip }, async (t) => {
  const env = await setup(t);
  const server = await env.start();
  assert.equal(statSync(env.path).mode & 0o777, 0o600);
  const clients = Array.from({ length: 20 }, () => env.client());
  await Promise.all(clients.map(async (client, i) => {
    assert.ok((await client.open(`c${i}`)).result);
    assert.equal(((await client.call('tools/list')).result!.tools as unknown[]).length, 1);
  }));
  assert.equal(server.connections().length, 20);
  assert.ok(server.connections().every((c) => /^c\d+$/.test(c.client) && c.cwd === process.cwd()));
});

test('over the limit a client gets a clear error and the others keep working', { skip }, async (t) => {
  const env = await setup(t, { maxConnections: 2 });
  const server = await env.start();
  const [a, b] = [env.client(), env.client()];
  await a.open();
  await b.open();
  const c = env.client();
  const refused = await c.open();
  assert.match(refused.error!.message, /limit of 2 MCP connections/);
  await until(() => c.code !== undefined, 'refused client exits');
  assert.equal(c.code, 1);
  assert.match(c.stderr, /limit of 2 MCP connections/);
  assert.equal(server.refused(), 1);
  assert.ok((await a.call('tools/list')).result);
  assert.ok((await b.call('tools/list')).result);

  a.child.kill('SIGKILL');
  await until(() => server.connections().length === 1, 'slot released after kill -9');
  assert.ok((await env.client().open()).result);
});

test('100 connect and disconnect cycles leave no slots taken', { skip }, async (t) => {
  const env = await setup(t, { maxConnections: 4 });
  const server = await env.start();
  for (let i = 0; i < 100; i++) {
    await new Promise<void>((resolve, reject) => {
      const socket = connect(env.path, () => {
        // Clean end, abrupt close and half-open, in turn.
        if (i % 3 === 0) socket.end();
        else if (i % 3 === 1) socket.destroy();
        else socket.end('{"jsonrpc":"2.0","id":1,"method":"ping"}\n');
      });
      socket.resume();
      socket.on('error', reject);
      socket.on('close', () => resolve());
    });
    await until(() => server.connections().length === 0, `cycle ${i}`);
  }
  assert.equal(server.refused(), 0);
});

test('a relay whose client is gone exits even if its stdin is still open', { skip }, async (t) => {
  const env = await setup(t);
  const server = await env.start();
  const launcher = spawn('sh', ['-c', `"$0" "$1" "$2" <&3 & sleep 60`, process.execPath, env.shim, env.path], {
    stdio: ['ignore', 'ignore', 'ignore', 'pipe'],
  });
  await until(() => server.connections().length === 1, 'relay connects');
  launcher.kill('SIGKILL');
  await until(() => server.connections().length === 0, 'orphaned relay leaves');
  launcher.stdio[3]?.destroy();
});

test('a restarted app gets its clients back, and calls in between fail clearly', { skip }, async (t) => {
  const env = await setup(t);
  const first = await env.start();
  const client = env.client();
  await client.open('claude-code');
  first.close();
  await until(() => !existsSync(env.path), 'socket removed');
  await wait(100);
  const during = await client.call('tools/call', { name: 'echo' });
  assert.match(during.error!.message, /Magic Term is closed/);
  const second = await env.start();
  await until(() => second.connections().some((c) => c.client === 'claude-code'), 'client reconnects and is named');
  assert.ok((await client.call('tools/call', { name: 'echo' })).result);
  assert.equal(client.messages.some((m) => m.id === 'magicterm-replay'), false);
  assert.equal(client.code, undefined);
});

test('a request in flight when the app closes is answered', { skip }, async (t) => {
  const env = await setup(t, { callTool: () => new Promise(() => {}) });
  const server = await env.start();
  const client = env.client();
  await client.open();
  const pending = client.call('tools/call', { name: 'echo' });
  await until(() => server.connections()[0].running === 1, 'call runs');
  server.close();
  assert.match((await pending).error!.message, /closed the connection/);
});

test('a relay that cannot connect says why and fails', { skip }, async (t) => {
  const env = await setup(t);
  const client = env.client();
  const reply = await client.open();
  await until(() => client.code !== undefined, 'exit');
  assert.equal(client.code, 1);
  assert.match(client.stderr, /Magic Term is closed, or AI tools \(MCP\) are off/);
  assert.ok(!reply.result);
});

test('a connection closed before the first reply is not a success', { skip }, async (t) => {
  const env = await setup(t);
  const { createServer } = await import('node:net');
  const silent = createServer((socket) => socket.destroy());
  await new Promise<void>((resolve) => silent.listen(env.path, resolve));
  t.after(() => silent.close());
  const client = env.client();
  await client.open();
  await until(() => client.code !== undefined, 'exit');
  assert.equal(client.code, 1);
  assert.match(client.stderr, /closed the connection/);
  assert.doesNotMatch(client.stderr, /Settings/);
});

test('disconnect ends a client for good', { skip }, async (t) => {
  const env = await setup(t);
  const server = await env.start();
  const client = env.client();
  await client.open();
  server.disconnect(server.connections()[0].id);
  await until(() => client.code !== undefined, 'exit');
  assert.match(client.stderr, /Disconnected by the user/);
  assert.equal(server.connections().length, 0);
});

test('a second app does not take the socket from the first', { skip }, async (t) => {
  const env = await setup(t);
  await env.start();
  await assert.rejects(env.start(), /Another Magic Term/);
  assert.ok((await env.client().open()).result);
});

test('a stale socket file is replaced', { skip }, async (t) => {
  const env = await setup(t);
  writeFileSync(env.path, '');
  await env.start();
  assert.ok((await env.client().open()).result);
});

test('a call is aborted when its client cancels or disconnects, and parallel calls are capped', { skip }, async (t) => {
  const aborted: string[] = [];
  const callers: McpCaller[] = [];
  const env = await setup(t, {
    callTool: (_name, _args, caller, signal) => {
      callers.push(caller);
      return new Promise((resolve) => signal.addEventListener('abort', () => {
        aborted.push(caller.client);
        resolve({ text: 'aborted' });
      }));
    },
  });
  const server = await env.start();
  const client = env.client();
  await client.open('cursor');
  client.notify('ignored');
  client.child.stdin!.write('{"jsonrpc":"2.0","id":"x","method":"tools/call","params":{"name":"echo"}}\n');
  await until(() => callers.length === 1, 'call starts');
  assert.equal(callers[0].client, 'cursor');
  client.notify('notifications/cancelled', { requestId: 'x' });
  await until(() => aborted.length === 1, 'cancelled');
  for (let i = 0; i < 16; i++) client.child.stdin!.write(`{"jsonrpc":"2.0","id":"p${i}","method":"tools/call","params":{"name":"echo"}}\n`);
  await until(() => server.connections()[0].running === 16, '16 running');
  const over = await client.call('tools/call', { name: 'echo' });
  assert.equal(over.result!.isError, true);
  assert.equal(client.messages.some((m) => m.id === 'x'), false);
  client.child.kill('SIGKILL');
  await until(() => aborted.length === 17, 'all aborted on disconnect');
});
