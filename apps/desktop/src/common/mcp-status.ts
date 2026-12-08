export interface McpClientInfo {
  id: string;
  client: string;
  /** Folder the client was started in; empty when its relay did not say. */
  cwd: string;
  connectedAt: number;
  calls: number;
  running: number;
}

export interface McpStatus {
  listening: boolean;
  /** Why the app is not listening although AI tools are on. */
  error: string | null;
  limit: number;
  /** Connections refused by the limit since the app started. */
  refused: number;
  connections: McpClientInfo[];
  /** Until when every call is approved without asking; null when that is off. */
  approveAllUntil: number | null;
}

/**
 * Channels of the toast window's own preload. They live here, not in @magicterm/shared,
 * so that preload shares no code with the main one: a shared chunk is a file a sandboxed
 * preload cannot load.
 */
export const TOAST_CHANNELS = { show: 'mcp:toastShow', answer: 'mcp:toastAnswer' } as const;

/** An approval shown in the corner of the screen while MagicTerm is in the background. */
export interface McpToast {
  id: string;
  client: string;
  server: string;
  command: string;
  risky: boolean;
  waiting: number;
  /** The app theme's colors, so the toast matches it. */
  colors: Record<string, string>;
}

export interface McpCallMessage {
  callId: string;
  name: string;
  args: Record<string, unknown>;
  connectionId: string;
  client: string;
  cwd: string;
}

/** Last part of a path, for either separator. */
export function folderName(path: string): string {
  return path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? '';
}
