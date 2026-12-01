import { useEffect, useState } from 'react';
import type { McpStatus } from '../../common/mcp-status';

/** Connected AI clients, kept current by the main process. */
export function useMcpStatus(): McpStatus | null {
  const [status, setStatus] = useState<McpStatus | null>(null);
  useEffect(() => {
    let cancelled = false;
    const off = window.electronAPI.mcp.onStatus(setStatus);
    void window.electronAPI.mcp.status().then((first) => {
      if (!cancelled) setStatus((current) => current ?? first);
    });
    return () => {
      cancelled = true;
      off();
    };
  }, []);
  return status;
}
