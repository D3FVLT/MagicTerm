import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useDeploys } from '../contexts/DeploysContext';
import { useServers } from '../contexts/ServersContext';
import { useTerminal } from '../contexts/TerminalContext';
import { openSettings } from '../lib/ai-settings';
import { mcpActivity, subscribeMcpActivity, type McpActivity, type McpCallStatus } from '../lib/mcp-activity';
import { useMcpStatus } from '../lib/mcp-status';
import { McpClients } from './McpClients';
import { ApproveAllBanner } from './McpApprovals';
import { Button } from './ui/Button';

const STATUS: Record<McpCallStatus, { label: string; dot: string; text: string }> = {
  running: { label: 'running', dot: 'bg-accent animate-pulse', text: 'text-accent' },
  waiting: { label: 'waiting for you', dot: 'bg-warning animate-pulse', text: 'text-warning' },
  ok: { label: 'done', dot: 'bg-success', text: 'text-fg-subtle' },
  denied: { label: 'denied', dot: 'bg-warning', text: 'text-warning' },
  error: { label: 'failed', dot: 'bg-danger', text: 'text-danger' },
  stopped: { label: 'stopped by you', dot: 'bg-warning', text: 'text-warning' },
  cancelled: { label: 'withdrawn by the client', dot: 'bg-fg-subtle', text: 'text-fg-subtle' },
};

function time(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function duration(call: McpActivity, now: number): string {
  const seconds = ((call.endedAt ?? now) - call.at) / 1000;
  return seconds < 10 ? `${seconds.toFixed(1)} s` : `${Math.round(seconds)} s`;
}

function CallDetails({ call }: { call: McpActivity }) {
  const { servers } = useServers();
  const { connect } = useTerminal();
  const { latestRun } = useDeploys();
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const box = useRef<HTMLPreElement>(null);
  const stick = useRef(true);
  const open = call.endedAt === null;
  const server = servers.find((item) => item.id === call.serverId);
  const deploy = open && call.status === 'running' && call.tool === 'run_deploy' ? latestRun(call.serverId, call.serviceId) : null;
  const output = deploy?.output || call.output;

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    stick.current = open;
    setError('');
    if (box.current) box.current.scrollTop = open ? box.current.scrollHeight : 0;
  }, [call.id, open]);

  useEffect(() => {
    if (open && stick.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [output, open]);

  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex items-start gap-3 border-b border-edge px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-fg">
            {call.tool}{call.target ? ` on ${call.target}` : ''}
          </p>
          <p className="mt-0.5 text-xs text-fg-subtle">
            {call.client}{call.project ? ` · ${call.project}` : ''}, {time(call.at)}, {duration(call, now)},{' '}
            <span className={STATUS[call.status].text}>{STATUS[call.status].label}</span>
          </p>
          {error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}
        </div>
        {call.tool === 'run_command' && call.status === 'running' && call.command && (
          <Button type="button" size="sm" variant="danger" onClick={() => { void window.electronAPI.mcp.stopExec(call.id); }}>
            Stop
          </Button>
        )}
        {server && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setError('');
              connect(server).catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not open a terminal'));
            }}
          >
            Open terminal
          </Button>
        )}
      </div>
      {(call.command || call.detail) && (
        <pre className="max-h-40 shrink-0 overflow-auto whitespace-pre-wrap break-words border-b border-edge bg-surface-1 px-4 py-2 font-mono text-xs text-fg">
          {call.command || call.detail}
        </pre>
      )}
      {call.command && call.detail && <p className="border-b border-edge px-4 py-1.5 text-xs text-fg-muted">{call.detail}</p>}
      <p className="px-4 pt-2 text-xs text-fg-subtle">{open ? 'Output' : call.gone ? 'Result, not delivered: the client is gone' : 'Sent to the client'}</p>
      <pre
        ref={box}
        className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words px-4 py-2 font-mono text-xs text-fg"
        onScroll={(event) => {
          const el = event.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {output || (call.status === 'waiting' ? 'Waiting for your answer.' : open ? 'No output yet.' : '')}
      </pre>
    </div>
  );
}

/** What AI tools do right now and did since the vault was unlocked. */
export function McpPage() {
  const status = useMcpStatus();
  const activity = useSyncExternalStore(subscribeMcpActivity, mcpActivity);
  const [clientId, setClientId] = useState<string | null>(null);
  const [callId, setCallId] = useState<string | null>(null);

  const selectedClient = status?.connections.some((item) => item.id === clientId) ? clientId : null;
  const calls = selectedClient ? activity.filter((call) => call.connectionId === selectedClient) : activity;
  // Follows the newest call until one is picked.
  const selected = calls.find((call) => call.id === callId) ?? calls[0] ?? null;

  return (
    <div className="flex h-full bg-app">
      <div className="flex w-64 shrink-0 flex-col border-r border-edge">
        <div className="flex items-center gap-2 px-4 pb-1 pt-3">
          <p className="flex-1 text-xs text-fg-subtle">
            Clients{status ? `, ${status.connections.length} of ${status.limit}` : ''}
          </p>
          <button type="button" className="text-xs text-fg-subtle hover:text-fg" onClick={() => openSettings('mcp')}>
            Settings
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          <div className="px-2 pb-2">
            <ApproveAllBanner status={status} />
          </div>
          {status && <McpClients status={status} selectedId={selectedClient} onSelect={setClientId} />}
        </div>
      </div>

      <div className="flex w-80 shrink-0 flex-col border-r border-edge">
        <div className="flex items-center gap-2 px-4 pb-1 pt-3">
          <p className="flex-1 text-xs text-fg-subtle">Calls{selectedClient ? ' of this client' : ''}</p>
          {callId && selected?.id === callId && calls[0]?.id !== callId && (
            <button type="button" className="text-xs text-fg-subtle hover:text-fg" onClick={() => setCallId(null)}>
              Follow newest
            </button>
          )}
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {calls.length === 0 && (
            <li className="px-2 py-1 text-xs text-fg-subtle">Nothing yet. Calls appear here as clients make them.</li>
          )}
          {calls.map((call) => (
            <li key={call.id}>
              <button
                type="button"
                className={`flex w-full items-start gap-2 rounded px-2 py-1.5 text-left ${selected?.id === call.id ? 'bg-surface-3' : 'hover:bg-surface-2'}`}
                onClick={() => setCallId(call.id)}
              >
                <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${STATUS[call.status].dot}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] text-fg">
                    {call.tool}{call.target ? ` · ${call.target}` : ''}
                  </span>
                  {(call.command || call.detail) && (
                    <span className="block truncate font-mono text-xs text-fg-muted">{call.command || call.detail}</span>
                  )}
                  <span className="block truncate text-xs text-fg-subtle">
                    {time(call.at)} {call.client}{call.project ? ` · ${call.project}` : ''}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="min-w-0 flex-1">
        {selected ? <CallDetails call={selected} /> : null}
      </div>
    </div>
  );
}
