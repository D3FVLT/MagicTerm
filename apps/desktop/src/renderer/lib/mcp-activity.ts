export type McpCallStatus = 'running' | 'waiting' | 'ok' | 'denied' | 'error' | 'stopped' | 'cancelled';

export interface McpActivity {
  id: string;
  at: number;
  endedAt: number | null;
  connectionId: string;
  client: string;
  /** Name of the folder the client was started in; empty when unknown. */
  project: string;
  tool: string;
  serverId: string;
  serviceId: string;
  target: string;
  /** What the user approves, for calls that change something. */
  command: string;
  detail: string;
  status: McpCallStatus;
  /** Live output while a command runs, then the reply. */
  output: string;
  /** The client cancelled or disconnected, so the reply reached nobody. */
  gone: boolean;
}

const MAX_ENTRIES = 200;
const MAX_OUTPUT = 64 * 1024;
let entries: McpActivity[] = [];
const listeners = new Set<() => void>();

function publish(next: McpActivity[]): void {
  entries = next;
  for (const listener of listeners) listener();
}

/** What AI tools did since the vault was unlocked. Kept in memory only. */
export function beginMcpCall(call: Pick<McpActivity, 'id' | 'connectionId' | 'client' | 'project' | 'tool' | 'serverId' | 'serviceId'>): void {
  publish([
    { ...call, at: Date.now(), endedAt: null, target: '', command: '', detail: '', status: 'running' as const, output: '', gone: false },
    ...entries,
  ].slice(0, MAX_ENTRIES));
}

export function updateMcpCall(id: string, patch: Partial<Pick<McpActivity, 'target' | 'command' | 'detail' | 'status' | 'gone'>>): void {
  publish(entries.map((entry) => {
    if (entry.id !== id) return entry;
    // A withdrawn approval also reports a denial; the withdrawal is what happened.
    return { ...entry, ...patch, status: entry.status === 'cancelled' ? 'cancelled' : patch.status ?? entry.status };
  }));
}

export function appendMcpOutput(id: string, text: string): void {
  publish(entries.map((entry) => (entry.id === id ? { ...entry, output: (entry.output + text).slice(-MAX_OUTPUT) } : entry)));
}

export function endMcpCall(id: string, reply: { text: string; isError?: boolean }): void {
  publish(entries.map((entry) => {
    if (entry.id !== id) return entry;
    const open = entry.status === 'running' || entry.status === 'waiting';
    return {
      ...entry,
      endedAt: Date.now(),
      status: open ? (reply.isError ? 'error' as const : 'ok' as const) : entry.status,
      output: entry.status === 'cancelled'
        ? 'Nothing was run.'
        : reply.text.length > MAX_OUTPUT ? `${reply.text.slice(0, MAX_OUTPUT)}\n…` : reply.text,
    };
  }));
}

export function clearMcpActivity(): void {
  publish([]);
}

export function mcpActivity(): McpActivity[] {
  return entries;
}

export function subscribeMcpActivity(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
