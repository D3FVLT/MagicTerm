import { useState, useRef, useEffect, useSyncExternalStore } from 'react';
import { useTerminal } from '../contexts/TerminalContext';
import { useServers } from '../contexts/ServersContext';
import { useAuth } from '../contexts/AuthContext';
import { useOrganizations } from '../contexts/OrganizationsContext';
import { SettingsModal, type SettingsTab } from './SettingsModal';
import { ChangelogModal } from './ChangelogModal';
import { PortForwardsPanel } from './PortForwardsPanel';
import { usePortForwards } from '../contexts/PortForwardsContext';
import { DONATE_URL } from '../lib/links';
import { OPEN_SETTINGS_EVENT } from '../lib/ai-settings';
import { mcpActivity, subscribeMcpActivity } from '../lib/mcp-activity';
import { useMcpStatus } from '../lib/mcp-status';
import { useApproveAllLeft } from './McpApprovals';

declare const __APP_VERSION__: string;

function countPanes(node: { type: string; children?: unknown[] }): number {
  if (node.type === 'pane') return 1;
  const children = node.children as { type: string; children?: unknown[] }[];
  if (!children) return 1;
  return children.reduce((sum, child) => sum + countPanes(child), 0);
}

export function TopBar() {
  const { tabs, activeView, setActiveView, disconnect, getSession } = useTerminal();
  const { servers } = useServers();
  const { logout, lockLocal, isLocalOnly, user } = useAuth();
  const { currentOrg, members } = useOrganizations();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [showChangelogModal, setShowChangelogModal] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const mcpStatus = useMcpStatus();
  const approveAllLeft = useApproveAllLeft(mcpStatus);
  const mcpCalls = useSyncExternalStore(subscribeMcpActivity, mcpActivity);
  const mcpWaiting = mcpCalls.some((call) => call.status === 'waiting');
  const mcpBusy = mcpCalls.some((call) => call.status === 'running');
  const { statusesFor } = usePortForwards();
  const [showForwards, setShowForwards] = useState(false);
  const forwardsRef = useRef<HTMLDivElement>(null);
  const activeTab = tabs.find((t) => t.rootSessionId === activeView);
  const activeForwards = activeTab
    ? Object.values(statusesFor(activeTab.rootSessionId)).filter((s) => s.state === 'listening').length
    : 0;
  const forwardErrors = activeTab
    ? Object.values(statusesFor(activeTab.rootSessionId)).some((s) => s.state === 'error')
    : false;

  useEffect(() => {
    if (!showForwards) return;
    const handler = (e: MouseEvent) => {
      if (forwardsRef.current && !forwardsRef.current.contains(e.target as Node)) {
        setShowForwards(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showForwards]);

  useEffect(() => {
    if (!activeTab) setShowForwards(false);
  }, [activeTab]);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const tab = (event as CustomEvent<{ tab?: SettingsTab }>).detail?.tab;
      if (tab) setSettingsTab(tab);
      setShowSettingsModal(true);
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, onOpen);
  }, []);

  const currentUserNickname = members.find((m) => m.userId === user?.id)?.nickname;
  const displayName = isLocalOnly ? 'Local' : (currentUserNickname || user?.email || 'User');

  useEffect(() => {
    if (!showUserMenu) return;
    const handler = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showUserMenu]);

  const getServerName = (serverId: string, fallbackName?: string) => {
    return servers.find((s) => s.id === serverId)?.name || fallbackName || 'Unknown';
  };

  return (
    <>
      <div className="drag-region flex h-11 flex-shrink-0 items-center border-b border-[var(--border)] bg-[var(--surface-1)]">
        {/* macOS traffic lights spacing */}
        <div className="w-[78px] flex-shrink-0" />

        <button
          onClick={() => setActiveView('vaults')}
          className={`no-drag flex h-full items-center gap-2 border-b-2 px-4 text-sm font-medium transition-colors ${
            activeView === 'vaults'
              ? 'border-[var(--accent)] text-[var(--fg)]'
              : 'border-transparent text-[var(--fg-subtle)] hover:text-[var(--fg)]'
          }`}
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
          </svg>
          Vaults
        </button>

        <button
          onClick={() => setActiveView('services')}
          className={`no-drag flex h-full items-center gap-2 border-b-2 px-4 text-sm font-medium transition-colors ${
            activeView === 'services'
              ? 'border-[var(--accent)] text-[var(--fg)]'
              : 'border-transparent text-[var(--fg-subtle)] hover:text-[var(--fg)]'
          }`}
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01" />
          </svg>
          Services
        </button>

        {(mcpStatus?.listening || mcpStatus?.error || activeView === 'mcp') && (
          <button
            onClick={() => setActiveView('mcp')}
            className={`no-drag flex h-full items-center gap-2 border-b-2 px-4 text-sm font-medium transition-colors ${
              activeView === 'mcp'
                ? 'border-[var(--accent)] text-[var(--fg)]'
                : 'border-transparent text-[var(--fg-subtle)] hover:text-[var(--fg)]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                mcpStatus?.error
                  ? 'bg-danger'
                  : mcpWaiting
                  ? 'bg-warning animate-pulse'
                  : mcpBusy
                  ? 'bg-accent animate-pulse'
                  : mcpStatus?.connections.length
                  ? 'bg-success'
                  : 'bg-fg-subtle'
              }`}
            />
            AI tools
            {approveAllLeft !== null && (
              <span className="text-xs text-warning" data-tooltip={`Everything runs without asking for ${approveAllLeft} more min`}>
                auto {approveAllLeft}m
              </span>
            )}
            {mcpStatus && mcpStatus.connections.length > 0 && (
              <span className="text-xs opacity-50">{mcpStatus.connections.length}</span>
            )}
          </button>
        )}

        <div className="no-drag flex h-full items-center gap-0.5 overflow-x-auto px-1">
          {tabs.map((tab) => {
            const isActive = activeView === tab.rootSessionId;
            const serverName = getServerName(tab.serverId, tab.serverName);
            const rootSession = getSession(tab.rootSessionId);
            const sessionType = rootSession?.type || 'terminal';
            const sessionStatus = rootSession?.status || 'disconnected';
            const paneCount = tab.splitTree.type === 'split' ? countPanes(tab.splitTree) : 1;

            const statusColor = sessionStatus === 'connected'
              ? 'bg-green-500'
              : sessionStatus === 'connecting'
              ? 'bg-yellow-500 animate-pulse'
              : sessionStatus === 'error' || (rootSession && sessionStatus === 'disconnected')
              ? 'bg-red-500'
              : 'bg-fg-subtle';

            return (
              <button
                key={tab.rootSessionId}
                onClick={() => setActiveView(tab.rootSessionId)}
                className={`group flex h-full flex-shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm transition-colors ${
                  isActive
                    ? 'border-[var(--accent)] text-[var(--fg)]'
                    : 'border-transparent text-[var(--fg-subtle)] hover:text-[var(--fg)]'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusColor}`} />
                <span className="max-w-[120px] truncate">{serverName}</span>
                <span className="text-xs opacity-50">
                  {sessionType === 'sftp' ? 'SFTP' : 'SSH'}
                </span>
                {paneCount > 1 && (
                  <span className="text-xs opacity-40">[{paneCount}]</span>
                )}
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    disconnect(tab.rootSessionId);
                  }}
                  className="ml-0.5 rounded p-0.5 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--border)]"
                  aria-label="Close" data-tooltip=""
                >
                  <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </span>
              </button>
            );
          })}
        </div>

        {/* Draggable spacer */}
        <div className="flex-1 h-full" />

        <div className="no-drag flex items-center gap-2 pr-4">
          {activeTab && (
            <div className="relative" ref={forwardsRef}>
              <button
                type="button"
                onClick={() => setShowForwards((v) => !v)}
                className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors ${
                  showForwards
                    ? 'bg-[var(--border)] text-[var(--fg)]'
                    : 'text-[var(--fg-subtle)] hover:bg-[var(--border)] hover:text-[var(--fg)]'
                }`}
                aria-label="Port forwarding"
                data-tooltip=""
              >
                <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
                Ports
                {activeForwards > 0 && (
                  <span className="rounded-full bg-green-500/20 px-1.5 text-[10px] font-medium text-green-500">{activeForwards}</span>
                )}
                {forwardErrors && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
              </button>
              {showForwards && (
                <PortForwardsPanel
                  key={activeTab.rootSessionId}
                  tabId={activeTab.rootSessionId}
                  serverId={activeTab.serverId}
                  onClose={() => setShowForwards(false)}
                />
              )}
            </div>
          )}

          {currentOrg && (
            <div className="flex items-center gap-1.5 rounded-md bg-[var(--border)] px-2 py-1">
              <div className="flex h-4 w-4 items-center justify-center rounded bg-accent text-[10px] font-medium text-accent-fg">
                {currentOrg.name[0].toUpperCase()}
              </div>
                   <span className="text-xs text-[var(--fg-subtle)]">{currentOrg.name}</span>
            </div>
          )}

          <div className="relative" ref={userMenuRef}>
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-xs font-medium text-accent-fg uppercase transition-opacity hover:opacity-90"
              data-tooltip={displayName}
            >
              {displayName[0]}
            </button>

            {showUserMenu && (
              <div className="animate-slide-down absolute right-0 top-full mt-2 z-50 min-w-[200px] rounded-lg border border-[var(--border)] bg-[var(--surface-1)] py-1 shadow-xl">
                <div className="border-b border-[var(--border)] px-3 py-2">
                  <div className="text-sm text-[var(--fg)]">{displayName}</div>
                  <div className="text-xs text-[var(--fg-subtle)]">v{__APP_VERSION__}</div>
                </div>
                <button
                  onClick={() => {
                    setSettingsTab('general');
                    setShowSettingsModal(true);
                    setShowUserMenu(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-[var(--fg)] hover:bg-[var(--border)]"
                >
                  <svg className="h-4 w-4 text-[var(--fg-subtle)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  Settings
                </button>
                <button
                  onClick={() => {
                    window.electronAPI.updater.check();
                    setShowUserMenu(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-[var(--fg)] hover:bg-[var(--border)]"
                >
                  <svg className="h-4 w-4 text-[var(--fg-subtle)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  Check for Updates
                </button>
                <button
                  onClick={() => {
                    setShowChangelogModal(true);
                    setShowUserMenu(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-[var(--fg)] hover:bg-[var(--border)]"
                >
                  <svg className="h-4 w-4 text-[var(--fg-subtle)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  What&apos;s new
                </button>
                <a
                  href={DONATE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowUserMenu(false)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-[var(--fg)] hover:bg-[var(--border)]"
                >
                  <svg className="h-4 w-4 text-[var(--accent)]" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                  </svg>
                  Support the project
                </a>
                <div className="my-1 border-t border-[var(--border)]" />
                <button
                  onClick={() => {
                    if (isLocalOnly) {
                      void lockLocal();
                    } else {
                      void logout();
                    }
                    setShowUserMenu(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-400 hover:bg-[var(--border)]"
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  {isLocalOnly ? 'Lock' : 'Sign Out'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <SettingsModal
        isOpen={showSettingsModal}
        initialTab={settingsTab}
        onClose={() => setShowSettingsModal(false)}
      />
      <ChangelogModal isOpen={showChangelogModal} onClose={() => setShowChangelogModal(false)} />
    </>
  );
}
