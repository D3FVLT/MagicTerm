import { app, BrowserWindow, IpcMain } from 'electron';
import Store from 'electron-store';
import { createHash, randomUUID } from 'crypto';
import { writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { IPC_CHANNELS, STORAGE_KEYS, type SSHConnectionConfig } from '@magicterm/shared';
import type { ToolResult } from '../common/mcp-protocol';
import { SHIM_SOURCE } from '../common/mcp-shim';
import type { McpCallMessage, McpStatus, McpToast } from '../common/mcp-status';
import { hideToast, isToastWindow, setupToastHandlers, showToast } from './mcp-toast';
import { MAX_COMMAND_BYTES, MAX_STDIN_BYTES, MCP_INSTRUCTIONS, MCP_TOOLS, parseMcpSettings, type McpSettings } from '../common/mcp-tools';
import { mcpSocketPathFor } from '../common/mcp-client-config';
import { createMcpServer, MAX_CONNECTIONS, type McpCaller } from './mcp-server';
import { execOverSsh } from './ssh-exec';

const store = new Store();

/** How long the user has to answer an approval prompt, on top of the command's own timeout. */
const APPROVAL_WINDOW_MS = 120_000;
const READ_TOOL_TIMEOUT_MS = 15_000;
/** Discovery can take two passes of up to 90 and 60 seconds on a slow host. */
const SCAN_TOOL_TIMEOUT_MS = 170_000;
const LOG_TOOL_TIMEOUT_MS = 60_000;
/** Approval, up to two sudo prompts of two minutes each, and the action itself. */
const SERVICE_ACTION_WAIT_MS = APPROVAL_WINDOW_MS + 2 * 120_000 + 180_000 + 30_000;
/** Approval plus an hour of deploy; longer runs go on in MagicTerm and their result is in the history. */
const DEPLOY_WAIT_MS = APPROVAL_WINDOW_MS + 60 * 60_000;
/** How often to try again while another Magic Term serves AI tools. */
const LISTEN_RETRY_MS = 10_000;

let wanted = false;
/** Kept in memory only, so a restart always ends it. */
let approveAllUntil: number | null = null;
let approveAllTimer: NodeJS.Timeout | null = null;
const MAX_APPROVE_ALL_MINUTES = 60;
let listening = false;
let listenError: string | null = null;
let retryTimer: NodeJS.Timeout | null = null;
let statusTimer: NodeJS.Timeout | null = null;
const execs = new Map<string, AbortController>();
const pendingCalls = new Map<string, { resolve: (result: ToolResult) => void; timer: NodeJS.Timeout }>();

function readSettings(): McpSettings {
  return parseMcpSettings(store.get(STORAGE_KEYS.MCP));
}

export function mcpSocketPath(): string {
  const userData = app.getPath('userData');
  const scope = createHash('sha256').update(userData).digest('hex').slice(0, 12);
  return mcpSocketPathFor(process.platform, userData, tmpdir(), scope);
}

function shimPath(): string {
  return join(app.getPath('userData'), 'mcp-stdio.cjs');
}

function mainWindow(): BrowserWindow | null {
  return BrowserWindow.getAllWindows().find((window) => !window.isDestroyed() && !isToastWindow(window)) ?? null;
}

/** Tools run in the renderer: that is where the vault is decrypted and where the user approves. */
function forwardToRenderer(
  name: string,
  args: Record<string, unknown>,
  caller: McpCaller,
  signal: AbortSignal
): Promise<ToolResult> {
  const window = mainWindow();
  if (!window) return Promise.resolve({ text: 'MagicTerm has no open window.', isError: true });

  const timeoutSeconds = typeof args.timeout_seconds === 'number' ? Math.min(Math.max(args.timeout_seconds, 1), 600) : 60;
  const waitMs = name === 'run_command'
    ? APPROVAL_WINDOW_MS + timeoutSeconds * 1000 + 30_000
    : name === 'run_service_action' ? SERVICE_ACTION_WAIT_MS
    : name === 'run_deploy' ? DEPLOY_WAIT_MS
    : name === 'scan_server' ? SCAN_TOOL_TIMEOUT_MS
      : name === 'read_service_logs' ? LOG_TOOL_TIMEOUT_MS : READ_TOOL_TIMEOUT_MS;

  const callId = randomUUID();
  return new Promise((resolve) => {
    const giveUp = (text: string) => {
      const pending = pendingCalls.get(callId);
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingCalls.delete(callId);
      // An approval nobody waits for must not stay on screen.
      if (!window.isDestroyed()) window.webContents.send(IPC_CHANNELS.MCP_CANCEL, callId);
      resolve({ text, isError: true });
    };
    const timer = setTimeout(() => giveUp('MagicTerm did not answer in time.'), waitMs);
    pendingCalls.set(callId, { resolve, timer });
    signal.addEventListener('abort', () => giveUp('The client cancelled this call.'), { once: true });
    const message: McpCallMessage = { callId, name, args, ...caller };
    window.webContents.send(IPC_CHANNELS.MCP_CALL, message);
  });
}

const server = createMcpServer({
  serverInfo: { name: 'MagicTerm', version: app.getVersion() },
  instructions: MCP_INSTRUCTIONS,
  tools: MCP_TOOLS,
  callTool: forwardToRenderer,
  onChange: () => sendStatus(),
  onRefused: (limit) => console.warn(`[MCP] connection refused: ${limit} clients are connected`),
});

function status(): McpStatus {
  return {
    listening,
    error: listenError,
    limit: MAX_CONNECTIONS,
    refused: server.refused(),
    connections: server.connections(),
    approveAllUntil: approveAllUntil !== null && approveAllUntil > Date.now() ? approveAllUntil : null,
  };
}

function sendStatus(): void {
  statusTimer ??= setTimeout(() => {
    statusTimer = null;
    mainWindow()?.webContents.send(IPC_CHANNELS.MCP_STATUS, status());
  }, 50);
}

async function start(): Promise<void> {
  wanted = true;
  if (listening) return;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  try {
    await server.listen(mcpSocketPath());
    if (!wanted) {
      server.close();
      return;
    }
    writeFileSync(shimPath(), SHIM_SOURCE, { mode: 0o600 });
    listening = true;
    listenError = null;
  } catch (err) {
    listenError = err instanceof Error ? err.message : 'Could not open the connection';
    console.error('[MCP] not listening:', listenError);
    if (wanted) retryTimer = setTimeout(() => void start(), LISTEN_RETRY_MS);
  }
  sendStatus();
}

export function stopMcp(): void {
  wanted = false;
  listening = false;
  listenError = null;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  server.close();
}

export function setupMcpHandlers(ipcMain: IpcMain): void {
  ipcMain.handle(IPC_CHANNELS.MCP_SETTINGS_GET, async () => ({ success: true, settings: readSettings() }));

  ipcMain.handle(IPC_CHANNELS.MCP_SETTINGS_SET, async (_event, input: unknown) => {
    const settings = parseMcpSettings(input);
    store.set(STORAGE_KEYS.MCP, settings);
    if (settings.enabled) await start();
    else stopMcp();
    return { success: true, settings };
  });

  ipcMain.handle(IPC_CHANNELS.MCP_CLIENT_CONFIG, async () => ({
    success: true,
    config: {
      command: process.execPath,
      args: [shimPath(), mcpSocketPath()],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    },
  }));

  ipcMain.handle(IPC_CHANNELS.MCP_STATUS_GET, async () => status());

  ipcMain.handle(IPC_CHANNELS.MCP_APPROVE_ALL, async (_event, minutes: unknown) => {
    if (approveAllTimer) clearTimeout(approveAllTimer);
    approveAllTimer = null;
    approveAllUntil = null;
    if (typeof minutes === 'number' && minutes > 0) {
      const ms = Math.min(minutes, MAX_APPROVE_ALL_MINUTES) * 60_000;
      approveAllUntil = Date.now() + ms;
      approveAllTimer = setTimeout(() => {
        approveAllUntil = null;
        approveAllTimer = null;
        sendStatus();
      }, ms);
    }
    sendStatus();
    return status();
  });

  ipcMain.handle(IPC_CHANNELS.MCP_TOAST, async (_event, toast: unknown) => {
    if (toast && typeof toast === 'object' && typeof (toast as McpToast).id === 'string') await showToast(toast as McpToast);
    else hideToast(typeof toast === 'string' ? toast : undefined);
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.MCP_DISCONNECT, async (_event, connectionId: unknown) => {
    if (typeof connectionId === 'string') server.disconnect(connectionId);
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.MCP_EXEC_STOP, async (_event, callId: unknown) => {
    if (typeof callId === 'string') execs.get(callId)?.abort();
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.MCP_RESULT, async (event, callId: unknown, result: unknown) => {
    if (typeof callId !== 'string') return { success: false };
    const pending = pendingCalls.get(callId);
    if (!pending || event.sender !== mainWindow()?.webContents) return { success: false };
    clearTimeout(pending.timer);
    pendingCalls.delete(callId);
    const raw = result && typeof result === 'object' ? (result as Record<string, unknown>) : {};
    pending.resolve({
      text: typeof raw.text === 'string' ? raw.text.slice(0, 200_000) : 'No result',
      isError: raw.isError === true,
      structured: raw.structured,
    });
    return { success: true };
  });

  ipcMain.handle(
    IPC_CHANNELS.MCP_EXEC,
    async (event, callId: unknown, config: SSHConnectionConfig, command: unknown, timeoutSeconds: unknown, stdin: unknown) => {
      if (typeof callId !== 'string' || !callId || execs.has(callId)) return { success: false, error: 'Bad call' };
      const bytes = (value: string) => Buffer.byteLength(value, 'utf8');
      if (typeof command !== 'string' || !command.trim() || bytes(command) > MAX_COMMAND_BYTES) {
        return { success: false, error: 'Bad command' };
      }
      if (stdin !== undefined && (typeof stdin !== 'string' || bytes(stdin) > MAX_STDIN_BYTES)) {
        return { success: false, error: 'Bad stdin' };
      }
      const seconds = typeof timeoutSeconds === 'number' && timeoutSeconds >= 1 && timeoutSeconds <= 600 ? timeoutSeconds : 60;
      const controller = new AbortController();
      execs.set(callId, controller);
      try {
        const result = await execOverSsh(config, command, {
          timeoutMs: seconds * 1000,
          stdin: typeof stdin === 'string' ? stdin : undefined,
          signal: controller.signal,
          onData: (text) => {
            if (!event.sender.isDestroyed()) event.sender.send(IPC_CHANNELS.MCP_EXEC_OUTPUT, callId, text);
          },
        });
        return { success: true, result };
      } catch (err) {
        return { success: false, error: err instanceof Error ? err.message.slice(0, 300) : 'Command failed' };
      } finally {
        execs.delete(callId);
      }
    }
  );

  setupToastHandlers(ipcMain, mainWindow);
  if (readSettings().enabled) void start();
}
