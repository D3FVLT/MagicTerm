import { useEffect, useState } from 'react';
import type { McpStatus } from '../../common/mcp-status';

function minutesLeft(until: number): number {
  return Math.max(1, Math.ceil((until - Date.now()) / 60_000));
}

/** Re-renders every 30 seconds while everything is approved, so the countdown stays right. */
export function useApproveAllLeft(status: McpStatus | null): number | null {
  const [, tick] = useState(0);
  const until = status?.approveAllUntil ?? null;
  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, [until]);
  return until && until > Date.now() ? minutesLeft(until) : null;
}

/** Shown wherever AI tools are, while every call runs without asking. */
export function ApproveAllBanner({ status }: { status: McpStatus | null }) {
  const left = useApproveAllLeft(status);
  if (left === null) return null;
  return (
    <div className="flex items-center gap-2 rounded bg-surface-2 px-2 py-1.5 text-xs text-warning">
      <span className="flex-1">Everything runs without asking for {left} more min.</span>
      <button type="button" className="font-medium hover:underline" onClick={() => { void window.electronAPI.mcp.approveAll(0); }}>
        Stop
      </button>
    </div>
  );
}
