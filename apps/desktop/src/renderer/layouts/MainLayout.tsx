import { useEffect } from 'react';
import { TerminalView } from '../components/TerminalView';
import { SFTPView } from '../components/SFTPView';
import { SplitContainer } from '../components/SplitContainer';
import { TopBar } from '../components/TopBar';
import { VaultsPage } from '../components/VaultsPage';
import { ServicesPage } from '../components/ServicesPage';
import { McpPage } from '../components/McpPage';
import { UpdateBanner } from '../components/UpdateBanner';
import { useTerminal } from '../contexts/TerminalContext';
import { useServers } from '../contexts/ServersContext';
import { McpBridge } from '../components/McpBridge';

export function MainLayout() {
  const { tabs, activeTabId, activeView, reconnect, getSession, splitPane, closePane } = useTerminal();
  const { servers } = useServers();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMeta = e.metaKey || e.ctrlKey;
      if (!isMeta) return;

      const activeTab = tabs.find((t) => t.rootSessionId === activeTabId);
      if (!activeTab) return;

      const rootSession = getSession(activeTab.rootSessionId);
      if (rootSession?.type !== 'terminal') return;

      const key = e.key.toLowerCase();

      if (key === 'd') {
        e.preventDefault();
        const direction = e.shiftKey ? 'vertical' : 'horizontal';
        splitPane(activeTab.focusedPaneId, direction);
      }

      if (key === 'w') {
        e.preventDefault();
        closePane(activeTab.focusedPaneId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tabs, activeTabId, getSession, splitPane, closePane]);

  const getServerName = (serverId: string, fallbackName?: string) => {
    return servers.find((s) => s.id === serverId)?.name || fallbackName;
  };

  return (
    <div className="flex h-screen flex-col bg-app">
      <TopBar />
      <UpdateBanner />
      <McpBridge />

      <div className="relative flex-1 overflow-hidden">
        <div className={`absolute inset-0 ${activeView === 'vaults' ? 'z-10 visible' : 'z-0 invisible'}`}>
          <VaultsPage />
        </div>

        <div className={`absolute inset-0 ${activeView === 'services' ? 'z-10 visible' : 'z-0 invisible'}`}>
          <ServicesPage />
        </div>

        <div className={`absolute inset-0 ${activeView === 'mcp' ? 'z-10 visible' : 'z-0 invisible'}`}>
          <McpPage />
        </div>

        {tabs.map((tab) => {
          const rootSession = getSession(tab.rootSessionId);
          const isActive = activeView === tab.rootSessionId;
          const sessionType = rootSession?.type || 'terminal';

          return (
            <div
              key={tab.rootSessionId}
              className={`absolute inset-0 ${isActive ? 'z-10 visible' : 'z-0 invisible'}`}
            >
              {sessionType === 'terminal' ? (
                tab.splitTree.type === 'split' ? (
                  <SplitContainer
                    node={tab.splitTree}
                    tabId={tab.rootSessionId}
                    focusedPaneId={tab.focusedPaneId}
                    isTabActive={isActive}
                  />
                ) : (
                  <TerminalView
                    sessionId={tab.rootSessionId}
                    serverName={getServerName(tab.serverId, tab.serverName)}
                    isActive={isActive}
                    onReconnect={reconnect}
                  />
                )
              ) : rootSession?.config ? (
                <SFTPView
                  sessionId={tab.rootSessionId}
                  serverName={getServerName(tab.serverId, tab.serverName) || 'SFTP'}
                  config={rootSession.config}
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
