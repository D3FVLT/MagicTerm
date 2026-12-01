import { folderName, type McpClientInfo, type McpStatus } from '../../common/mcp-status';

function since(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function clientTitle(client: Pick<McpClientInfo, 'client' | 'cwd'>): string {
  const project = folderName(client.cwd);
  return `${client.client || 'Connecting'}${project ? ` · ${project}` : ''}`;
}

export function McpClients({ status, selectedId, onSelect }: {
  status: McpStatus;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
}) {
  return (
    <div>
      {status.error && <p className="px-2 py-1 text-xs text-danger" role="alert">{status.error}</p>}
      {status.refused > 0 && (
        <p className="px-2 py-1 text-xs text-warning">
          {status.refused} {status.refused === 1 ? 'connection was' : 'connections were'} refused by the limit of {status.limit}.
        </p>
      )}
      {status.connections.length === 0 && !status.error && <p className="px-2 py-1 text-xs text-fg-subtle">No clients are connected.</p>}
      <ul>
        {status.connections.map((client) => (
          <li
            key={client.id}
            className={`group flex items-center gap-2 rounded px-2 py-1.5 ${selectedId === client.id ? 'bg-surface-3' : onSelect ? 'hover:bg-surface-2' : ''}`}
          >
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              disabled={!onSelect}
              onClick={() => onSelect?.(selectedId === client.id ? null : client.id)}
              data-tooltip={client.cwd}
            >
              <span className="block truncate text-[13px] text-fg">{clientTitle(client)}</span>
              <span className="block text-xs text-fg-subtle">
                since {since(client.connectedAt)}, {client.calls} {client.calls === 1 ? 'call' : 'calls'}
                {client.running > 0 && <span className="text-accent">, {client.running} running</span>}
              </span>
            </button>
            <button
              type="button"
              className="shrink-0 rounded px-1.5 py-0.5 text-xs text-fg-subtle hover:bg-surface-3 hover:text-danger"
              onClick={() => { void window.electronAPI.mcp.disconnect(client.id); }}
            >
              Disconnect
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
