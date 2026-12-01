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
