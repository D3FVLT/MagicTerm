import { randomUUID } from 'node:crypto';
import { chmodSync, existsSync, unlinkSync } from 'node:fs';
import { connect, createServer, type Server as NetServer, type Socket } from 'node:net';
import {
  createLineReader,
  createMcpSession,
  rpcError,
  RPC_PARSE_ERROR,
  type McpTool,
  type ToolResult,
} from '../common/mcp-protocol.js';
import { SHIM_BYE, SHIM_HELLO } from '../common/mcp-shim.js';

/** An idle client costs one socket; this only stops a runaway launcher. */
export const MAX_CONNECTIONS = 64;
/** Calls are what cost something: approvals, SSH connections, scans. */
export const MAX_CALLS_PER_CONNECTION = 16;
const MAX_REFUSING = 32;
const REFUSE_WAIT_MS = 2000;
const END_GRACE_MS = 5000;
const RPC_SERVER_ERROR = -32000;

export interface McpConnectionInfo {
  id: string;
  client: string;
  /** Folder the client was started in, as its relay reports it; empty when unknown. */
  cwd: string;
  connectedAt: number;
  calls: number;
  running: number;
}

export interface McpCaller {
  connectionId: string;
  client: string;
  cwd: string;
}

export interface McpServerOptions {
  serverInfo: { name: string; version: string };
  instructions: string;
  tools: McpTool[];
  callTool(name: string, args: Record<string, unknown>, caller: McpCaller, signal: AbortSignal): Promise<ToolResult>;
  onChange?(): void;
  onRefused?(limit: number): void;
  maxConnections?: number;
}

interface Connection {
  info: McpConnectionInfo;
  socket: Socket;
  relay: boolean;
  closeSession(): void;
}

export interface McpServer {
  listen(path: string): Promise<void>;
  close(): void;
  connections(): McpConnectionInfo[];
  refused(): number;
  disconnect(id: string): void;
}

/** True when another process answers on the path, so its socket file must not be removed. */
function isServed(path: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = connect(path);
    const done = (served: boolean) => {
      probe.destroy();
      resolve(served);
    };
    probe.setTimeout(1000, () => done(true));
    probe.once('connect', () => done(true));
    probe.once('error', () => done(false));
  });
}

export function createMcpServer(options: McpServerOptions): McpServer {
  const maxConnections = options.maxConnections ?? MAX_CONNECTIONS;
  const connections = new Map<string, Connection>();
  const refusing = new Set<Socket>();
  let refusedCount = 0;
  let server: NetServer | null = null;
  const changed = () => options.onChange?.();

  const refuse = (socket: Socket) => {
    refusedCount += 1;
    options.onRefused?.(maxConnections);
    changed();
    if (refusing.size >= MAX_REFUSING) {
      socket.destroy();
      return;
    }
    refusing.add(socket);
    const timer = setTimeout(() => socket.destroy(), REFUSE_WAIT_MS);
    socket.setEncoding('utf8');
    const read = createLineReader((line) => {
      let id: unknown;
      try {
        id = (JSON.parse(line) as { id?: unknown }).id;
      } catch {
        return;
      }
      if (typeof id !== 'string' && typeof id !== 'number') return;
      const text = `MagicTerm: the limit of ${maxConnections} MCP connections is reached. Disconnect unused clients in Magic Term, AI tools.`;
      socket.end(`${JSON.stringify(rpcError(id, RPC_SERVER_ERROR, text))}\n`);
    });
    socket.on('data', (chunk: string) => read(chunk));
    socket.on('error', () => socket.destroy());
    socket.on('close', () => {
      clearTimeout(timer);
      refusing.delete(socket);
    });
  };

  const serve = (socket: Socket) => {
    if (connections.size >= maxConnections) {
      refuse(socket);
      return;
    }
    const info: McpConnectionInfo = { id: randomUUID(), client: '', cwd: '', connectedAt: Date.now(), calls: 0, running: 0 };
    const session = createMcpSession({
      serverInfo: options.serverInfo,
      instructions: options.instructions,
      tools: options.tools,
      onClient: (name) => {
        if (info.client === name) return;
        info.client = name;
        changed();
      },
      callTool: async (name, args, client, signal) => {
        if (info.running >= MAX_CALLS_PER_CONNECTION) {
          return { text: `This client already has ${MAX_CALLS_PER_CONNECTION} calls running in Magic Term. Wait for one to finish.`, isError: true };
        }
        info.calls += 1;
        info.running += 1;
        changed();
        try {
          return await options.callTool(name, args, { connectionId: info.id, client, cwd: info.cwd }, signal);
        } finally {
          info.running -= 1;
          changed();
        }
      },
    });
    const connection: Connection = { info, socket, relay: false, closeSession: () => session.close() };
    connections.set(info.id, connection);
    changed();

    const send = (message: unknown) => {
      if (!socket.destroyed && socket.writable) socket.write(`${JSON.stringify(message)}\n`);
    };
    const read = createLineReader((line) => {
      let message: unknown;
      try {
        message = JSON.parse(line);
      } catch {
        send(rpcError(null, RPC_PARSE_ERROR, 'Parse error'));
        return;
      }
      const hello = message as { method?: unknown; params?: { cwd?: unknown } } | null;
      if (hello?.method === SHIM_HELLO) {
        connection.relay = true;
        if (typeof hello.params?.cwd === 'string') info.cwd = hello.params.cwd.slice(0, 500);
        changed();
        return;
      }
      void session.handle(message).then((response) => {
        if (response) send(response);
      });
    });
    socket.setEncoding('utf8');
    socket.on('data', (chunk: string) => read(chunk));
    socket.on('error', () => socket.destroy());
    // The client is gone once it ends; unread replies must not keep the slot.
    socket.on('end', () => setTimeout(() => socket.destroy(), END_GRACE_MS).unref());
    socket.on('close', () => {
      if (!connections.delete(info.id)) return;
      session.close();
      changed();
    });
  };

  const drop = (connection: Connection) => {
    connections.delete(connection.info.id);
    connection.closeSession();
  };

  return {
    async listen(path) {
      if (server) return;
      const pipe = path.startsWith('\\\\');
      if (!pipe && existsSync(path)) {
        if (await isServed(path)) throw new Error('Another Magic Term is already open and serves AI tools.');
        unlinkSync(path);
      }
      if (server) return;
      const next = createServer(serve);
      server = next;
      await new Promise<void>((resolve, reject) => {
        // The socket must never be reachable by other users, not even before the chmod below.
        const previousUmask = pipe ? null : process.umask(0o177);
        const restore = () => {
          if (previousUmask !== null) process.umask(previousUmask);
        };
        next.once('error', (err: NodeJS.ErrnoException) => {
          restore();
          if (server === next) server = null;
          reject(err.code === 'EADDRINUSE' ? new Error('Another Magic Term is already open and serves AI tools.') : err);
        });
        next.listen(path, () => {
          restore();
          if (!pipe) chmodSync(path, 0o600);
          resolve();
        });
      });
    },
    close() {
      for (const connection of [...connections.values()]) {
        drop(connection);
        connection.socket.destroy();
      }
      for (const socket of refusing) socket.destroy();
      server?.close();
      server = null;
      changed();
    },
    connections: () => [...connections.values()].map((connection) => ({ ...connection.info })),
    refused: () => refusedCount,
    disconnect(id) {
      const connection = connections.get(id);
      if (!connection) return;
      drop(connection);
      // Without this the relay would reconnect by itself.
      if (connection.relay) connection.socket.write(`${JSON.stringify({ jsonrpc: '2.0', method: SHIM_BYE })}\n`);
      connection.socket.end();
      setTimeout(() => connection.socket.destroy(), 1000).unref();
      changed();
    },
  };
}
