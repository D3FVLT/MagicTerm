/** Sent by the relay to the app, so the user can tell several copies of one client apart. */
export const SHIM_HELLO = 'notifications/magicterm/hello';
/** Sent by the app to the relay: the user disconnected this client, do not reconnect. */
export const SHIM_BYE = 'notifications/magicterm/bye';

/**
 * Launched by Claude Code, Cursor or Codex as `ELECTRON_RUN_AS_NODE=1 <MagicTerm> mcp-stdio.cjs <socket>`.
 * Relays lines between the client's stdio and the running app; it holds no secrets and has no
 * dependencies. When the app restarts it reconnects and repeats the client's handshake, so the
 * client keeps its tools. Written to the user data folder, outside the app archive.
 */
export const SHIM_SOURCE = `'use strict';
const net = require('net');
const path = process.argv[2];
const CLOSED = 'Magic Term is closed, or AI tools (MCP) are off in its Settings.';
const DROPPED = 'Magic Term closed the connection.';
const REPLAY = 'magicterm-replay';

let socket = null;
let online = false;
let ready = false;
let replaying = false;
let retry = null;
let delay = 500;
let refusal = '';
let initLine = '';
let initializedLine = '';
let queue = [];
const pending = new Map();

const quit = (code, message) => {
  if (message) process.stderr.write('MagicTerm MCP: ' + message + '\\n');
  // Pipe writes are asynchronous on Windows, so the last message needs a moment.
  if (process.platform === 'win32') setTimeout(() => process.exit(code), 100);
  else process.exit(code);
};
const reply = (message) => process.stdout.write(JSON.stringify(message) + '\\n');
const explain = (err) => (err.code === 'ENOENT' || err.code === 'ECONNREFUSED'
  ? CLOSED
  : err.code === 'EPIPE' || err.code === 'ECONNRESET' ? DROPPED : 'Cannot reach Magic Term: ' + err.message);
const failAll = (text) => {
  for (const id of pending.values()) reply({ jsonrpc: '2.0', id, error: { code: -32000, message: text } });
  pending.clear();
  queue = [];
};
const parse = (line) => {
  try {
    const value = JSON.parse(line);
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
};
const lines = (onLine) => {
  let buffer = '';
  return (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\\n')) !== -1) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      if (line.trim()) onLine(line);
    }
  };
};
const flush = () => {
  const waiting = queue;
  queue = [];
  for (const line of waiting) socket.write(line + '\\n');
};

function connect() {
  if (socket) return;
  clearTimeout(retry);
  retry = null;
  let problem = null;
  const current = net.connect(path);
  socket = current;
  current.setEncoding('utf8');
  current.on('connect', () => {
    online = true;
    current.write(JSON.stringify({ jsonrpc: '2.0', method: '${SHIM_HELLO}', params: { cwd: process.cwd(), pid: process.pid } }) + '\\n');
    if (ready && initLine) {
      replaying = true;
      current.write(JSON.stringify(Object.assign(parse(initLine), { id: REPLAY })) + '\\n');
      return;
    }
    delay = 500;
    flush();
  });
  current.on('data', lines((line) => {
    const message = parse(line);
    if (message.method === '${SHIM_BYE}') {
      failAll('The user disconnected this client in Magic Term.');
      quit(1, 'Disconnected by the user in Magic Term.');
      return;
    }
    if (message.id === REPLAY) {
      if (message.error) {
        current.destroy();
        return;
      }
      replaying = false;
      delay = 500;
      if (initializedLine) current.write(initializedLine + '\\n');
      flush();
      return;
    }
    if (message.id !== undefined && !message.method) {
      pending.delete(JSON.stringify(message.id));
      if (message.result) ready = true;
      else if (!ready && message.error) refusal = String(message.error.message || '');
    }
    process.stdout.write(line + '\\n');
  }));
  current.on('error', (err) => {
    problem = err;
  });
  current.on('close', () => {
    socket = null;
    online = false;
    replaying = false;
    const text = problem ? explain(problem) : DROPPED;
    if (!ready) {
      if (!refusal) failAll(text);
      quit(1, refusal || text);
      return;
    }
    failAll(text + ' The connection is restored as soon as Magic Term is back; ask the user to open it.');
    retry = setTimeout(connect, delay);
    delay = Math.min(delay * 2, 5000);
  });
}

process.stdin.setEncoding('utf8');
process.stdin.on('data', lines((line) => {
  const message = parse(line);
  if (message.method === 'initialize') initLine = line;
  if (message.method === 'notifications/initialized') initializedLine = line;
  if (message.method && message.id !== undefined) pending.set(JSON.stringify(message.id), message.id);
  if (online && !replaying) {
    socket.write(line + '\\n');
    return;
  }
  if (message.method && message.id !== undefined) queue.push(line);
  connect();
}));
process.stdin.on('end', () => {
  if (socket) socket.end();
  setTimeout(() => quit(0), 1000).unref();
  clearTimeout(retry);
  if (!socket) quit(0);
  socket.removeAllListeners('close');
  socket.on('close', () => quit(0));
});
process.stdout.on('error', () => quit(0));

// A client that was killed can leave stdin open in another process; a new parent means it is gone.
const parent = process.ppid;
setInterval(() => {
  if (process.ppid !== parent) quit(0);
}, 2000).unref();

connect();
`;
