import { contextBridge, ipcRenderer } from 'electron';
import type { McpCallMessage, McpStatus, McpToast } from '../common/mcp-status';
import {
  IPC_CHANNELS,
  type SSHConnectionConfig,
  type TerminalSize,
  type TransferProgress,
} from '@magicterm/shared';

export type SSHDataCallback = (sessionId: string, data: string) => void;
export type SSHStatusCallback = (sessionId: string, status: string, error?: string) => void;
export type TransferProgressCallback = (progress: TransferProgress) => void;

export interface UpdateStatus {
  status: 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  info?: {
    version: string;
    releaseDate: string;
    releaseNotes?: string;
  };
  progress?: number;
  error?: string;
}

export type UpdateStatusCallback = (status: UpdateStatus) => void;

const api = {
  ssh: {
    connect: (sessionId: string, config: SSHConnectionConfig) =>
      ipcRenderer.invoke(IPC_CHANNELS.SSH_CONNECT, sessionId, config),
    disconnect: (sessionId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SSH_DISCONNECT, sessionId),
    sendData: (sessionId: string, data: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SSH_DATA, sessionId, data),
    resize: (sessionId: string, size: TerminalSize) =>
      ipcRenderer.invoke(IPC_CHANNELS.SSH_RESIZE, sessionId, size),
    onData: (callback: SSHDataCallback) => {
      const handler = (_event: Electron.IpcRendererEvent, sessionId: string, data: string) => {
        callback(sessionId, data);
      };
      ipcRenderer.on(IPC_CHANNELS.SSH_DATA, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.SSH_DATA, handler);
    },
    onStatus: (callback: SSHStatusCallback) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        sessionId: string,
        status: string,
        error?: string
      ) => {
        callback(sessionId, status, error);
      };
      ipcRenderer.on(IPC_CHANNELS.SSH_STATUS, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.SSH_STATUS, handler);
    },
  },
  portForward: {
    start: (key: string, config: SSHConnectionConfig, preset: unknown) =>
      ipcRenderer.invoke(IPC_CHANNELS.PORT_FORWARD_START, key, config, preset),
    stop: (key: string, presetId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.PORT_FORWARD_STOP, key, presetId),
    stopAll: (key: string) => ipcRenderer.invoke(IPC_CHANNELS.PORT_FORWARD_STOP_ALL, key),
    list: (key: string) => ipcRenderer.invoke(IPC_CHANNELS.PORT_FORWARD_LIST, key),
    onStatus: (callback: (key: string, status: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, key: string, status: unknown) => callback(key, status);
      ipcRenderer.on(IPC_CHANNELS.PORT_FORWARD_STATUS, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.PORT_FORWARD_STATUS, handler);
    },
  },
  monitor: {
    discover: (serverId: string, config: SSHConnectionConfig, sudoPassword?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITOR_DISCOVER, serverId, config, sudoPassword),
    disconnect: (serverId: string) => ipcRenderer.invoke(IPC_CHANNELS.MONITOR_DISCONNECT, serverId),
    watch: (serverId: string, config: SSHConnectionConfig, discovery: unknown) =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITOR_WATCH, serverId, config, discovery),
    unwatch: (serverId: string) => ipcRenderer.invoke(IPC_CHANNELS.MONITOR_UNWATCH, serverId),
    checkSites: (serverId: string) => ipcRenderer.invoke(IPC_CHANNELS.MONITOR_CHECK_SITES, serverId),
    onSample: (callback: (serverId: string, sample: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, serverId: string, sample: unknown) => callback(serverId, sample);
      ipcRenderer.on(IPC_CHANNELS.MONITOR_SAMPLE, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MONITOR_SAMPLE, handler);
    },
    startLogs: (streamId: string, serverId: string, config: SSHConnectionConfig, service: unknown, options: unknown) =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITOR_LOGS_START, streamId, serverId, config, service, options),
    stopLogs: (streamId: string) => ipcRenderer.invoke(IPC_CHANNELS.MONITOR_LOGS_STOP, streamId),
    onLogData: (callback: (streamId: string, text: string) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, streamId: string, text: string) => callback(streamId, text);
      ipcRenderer.on(IPC_CHANNELS.MONITOR_LOG_DATA, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MONITOR_LOG_DATA, handler);
    },
    onLogEnd: (callback: (streamId: string, result: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, streamId: string, result: unknown) => callback(streamId, result);
      ipcRenderer.on(IPC_CHANNELS.MONITOR_LOG_END, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MONITOR_LOG_END, handler);
    },
    readLogs: (serverId: string, config: SSHConnectionConfig, service: unknown, lines: number, sudoPassword?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITOR_LOGS_READ, serverId, config, service, lines, sudoPassword),
    action: (serverId: string, config: SSHConnectionConfig, request: unknown, sudoPassword?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITOR_ACTION, serverId, config, request, sudoPassword),
    startDeploy: (runId: string, serverId: string, config: SSHConnectionConfig, scenario: unknown) =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITOR_DEPLOY_START, runId, serverId, config, scenario),
    answerDeploy: (runId: string, askId: string, value: string | null) =>
      ipcRenderer.invoke(IPC_CHANNELS.MONITOR_DEPLOY_ANSWER, runId, askId, value),
    cancelDeploy: (runId: string) => ipcRenderer.invoke(IPC_CHANNELS.MONITOR_DEPLOY_CANCEL, runId),
    onDeployEvent: (callback: (runId: string, event: unknown) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, runId: string, event: unknown) => callback(runId, event);
      ipcRenderer.on(IPC_CHANNELS.MONITOR_DEPLOY_EVENT, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MONITOR_DEPLOY_EVENT, handler);
    },
  },
  auth: {
    setMasterKeyHash: (hash: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CRYPTO_SET_MASTER_KEY, hash),
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_STATUS),
    logout: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_LOGOUT),
  },
  servers: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.SERVERS_LIST),
    add: (server: unknown) => ipcRenderer.invoke(IPC_CHANNELS.SERVERS_ADD, server),
    update: (id: string, updates: unknown) =>
      ipcRenderer.invoke(IPC_CHANNELS.SERVERS_UPDATE, id, updates),
    delete: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.SERVERS_DELETE, id),
  },
  updater: {
    getPlatform: () => ipcRenderer.invoke('updater:getPlatform'),
    check: () => ipcRenderer.invoke('updater:check'),
    download: () => ipcRenderer.invoke('updater:download'),
    install: () => ipcRenderer.invoke('updater:install'),
    openReleasePage: () => ipcRenderer.invoke('updater:openReleasePage'),
    onStatus: (callback: UpdateStatusCallback) => {
      const handler = (_event: Electron.IpcRendererEvent, status: UpdateStatus) => {
        callback(status);
      };
      ipcRenderer.on('updater:status', handler);
      return () => ipcRenderer.removeListener('updater:status', handler);
    },
  },
  sftp: {
    connect: (sessionId: string, config: SSHConnectionConfig) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_CONNECT, sessionId, config),
    disconnect: (sessionId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_DISCONNECT, sessionId),
    list: (sessionId: string, remotePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_LIST, sessionId, remotePath),
    stat: (sessionId: string, remotePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_STAT, sessionId, remotePath),
    download: (sessionId: string, transferId: string, remotePath: string, localPath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_DOWNLOAD, sessionId, transferId, remotePath, localPath),
    upload: (sessionId: string, transferId: string, localPath: string, remotePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_UPLOAD, sessionId, transferId, localPath, remotePath),
    delete: (sessionId: string, remotePath: string, isDirectory: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_DELETE, sessionId, remotePath, isDirectory),
    rename: (sessionId: string, oldPath: string, newPath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_RENAME, sessionId, oldPath, newPath),
    mkdir: (sessionId: string, remotePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_MKDIR, sessionId, remotePath),
    readFile: (sessionId: string, remotePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_READ_FILE, sessionId, remotePath),
    writeFile: (sessionId: string, remotePath: string, content: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SFTP_WRITE_FILE, sessionId, remotePath, content),
    pickUploadFiles: () => ipcRenderer.invoke('sftp:pickUploadFiles'),
    pickDownloadDestination: (suggestedName: string) =>
      ipcRenderer.invoke('sftp:pickDownloadDestination', suggestedName),
    onProgress: (callback: TransferProgressCallback) => {
      const handler = (_event: Electron.IpcRendererEvent, progress: TransferProgress) => {
        callback(progress);
      };
      ipcRenderer.on(IPC_CHANNELS.SFTP_PROGRESS, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.SFTP_PROGRESS, handler);
    },
  },
  localFs: {
    getHome: () => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_GET_HOME),
    list: (dirPath: string) => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_LIST, dirPath),
    openFile: (filePath: string) => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_OPEN_FILE, filePath),
    reveal: (filePath: string) => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_REVEAL, filePath),
  },
  clipboard: {
    writeText: (text: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CLIPBOARD_WRITE, text),
    readText: () => ipcRenderer.invoke(IPC_CHANNELS.CLIPBOARD_READ),
  },
  masterPassword: {
    save: (password: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CRYPTO_SAVE_MASTER_PASSWORD, password),
    get: () =>
      ipcRenderer.invoke(IPC_CHANNELS.CRYPTO_GET_SAVED_MASTER_PASSWORD),
    clear: () =>
      ipcRenderer.invoke(IPC_CHANNELS.CRYPTO_CLEAR_SAVED_MASTER_PASSWORD),
  },
  masterKey: {
    setVerifier: (verifier: string | null) =>
      ipcRenderer.invoke(IPC_CHANNELS.CRYPTO_SET_VERIFIER, verifier),
    createVerifier: (password: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CRYPTO_CREATE_VERIFIER, password),
    verify: (password: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CRYPTO_VERIFY_MASTER_PASSWORD, password),
    getVerifier: () =>
      ipcRenderer.invoke(IPC_CHANNELS.CRYPTO_GET_VERIFIER),
    checkVerifier: (password: string, verifier: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CRYPTO_CHECK_VERIFIER, password, verifier),
  },
  localVault: {
    status: () => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_VAULT_STATUS),
    setMode: (enabled: boolean) => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_VAULT_SET_MODE, enabled),
    create: () => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_VAULT_CREATE),
    unlock: (password: string) => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_VAULT_UNLOCK, password),
    open: () => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_VAULT_OPEN),
    replace: (document: unknown) => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_VAULT_REPLACE, document),
    lock: () => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_VAULT_LOCK),
    delete: () => ipcRenderer.invoke(IPC_CHANNELS.LOCAL_VAULT_DELETE),
  },
  sshHostKeys: {
    list: () => ipcRenderer.invoke('sshHostKeys:list'),
    trust: (host: string, port: number, fingerprint: string) =>
      ipcRenderer.invoke('sshHostKeys:trust', host, port, fingerprint),
    forget: (host: string, port: number) =>
      ipcRenderer.invoke('sshHostKeys:forget', host, port),
  },
  secureStorage: {
    get: (key: string) => ipcRenderer.invoke(IPC_CHANNELS.SECURE_STORAGE_GET, key),
    set: (key: string, value: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SECURE_STORAGE_SET, key, value),
    remove: (key: string) => ipcRenderer.invoke(IPC_CHANNELS.SECURE_STORAGE_REMOVE, key),
  },
  proxy: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.PROXY_GET),
    set: (config: { enabled: boolean; type: string; host: string; port: number; username?: string; password?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROXY_SET, config),
    test: () => ipcRenderer.invoke(IPC_CHANNELS.PROXY_TEST),
  },
  terminalSettings: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.TERMINAL_SETTINGS_GET),
    set: (settings: Record<string, unknown>) =>
      ipcRenderer.invoke(IPC_CHANNELS.TERMINAL_SETTINGS_SET, settings),
  },
  aiSettings: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.AI_SETTINGS_GET),
    set: (settings: unknown) => ipcRenderer.invoke(IPC_CHANNELS.AI_SETTINGS_SET, settings),
  },
  ai: {
    complete: (input: unknown) => ipcRenderer.invoke(IPC_CHANNELS.AI_COMPLETE, input),
    cancel: (requestId: string) => ipcRenderer.invoke(IPC_CHANNELS.AI_CANCEL, requestId),
    onDelta: (callback: (event: { requestId: string; delta: string }) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: { requestId: string; delta: string }) => callback(payload);
      ipcRenderer.on(IPC_CHANNELS.AI_DELTA, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.AI_DELTA, handler);
    },
    verify: (input: unknown) => ipcRenderer.invoke(IPC_CHANNELS.AI_VERIFY, input),
  },
  sshConfig: {
    import: () => ipcRenderer.invoke(IPC_CHANNELS.SSH_CONFIG_IMPORT),
  },
  mcp: {
    getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.MCP_SETTINGS_GET),
    setSettings: (settings: unknown) => ipcRenderer.invoke(IPC_CHANNELS.MCP_SETTINGS_SET, settings),
    clientConfig: () => ipcRenderer.invoke(IPC_CHANNELS.MCP_CLIENT_CONFIG),
    status: () => ipcRenderer.invoke(IPC_CHANNELS.MCP_STATUS_GET),
    onStatus: (callback: (status: McpStatus) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, status: McpStatus) => callback(status);
      ipcRenderer.on(IPC_CHANNELS.MCP_STATUS, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MCP_STATUS, handler);
    },
    disconnect: (connectionId: string) => ipcRenderer.invoke(IPC_CHANNELS.MCP_DISCONNECT, connectionId),
    approveAll: (minutes: number) => ipcRenderer.invoke(IPC_CHANNELS.MCP_APPROVE_ALL, minutes),
    toast: (toast: McpToast | string) => ipcRenderer.invoke(IPC_CHANNELS.MCP_TOAST, toast),
    onToastChoice: (callback: (id: string, choice: 'run' | 'deny' | 'open') => void) => {
      const handler = (_event: Electron.IpcRendererEvent, id: string, choice: 'run' | 'deny' | 'open') => callback(id, choice);
      ipcRenderer.on(IPC_CHANNELS.MCP_TOAST_CHOICE, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MCP_TOAST_CHOICE, handler);
    },
    onCall: (callback: (call: McpCallMessage) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, call: McpCallMessage) => callback(call);
      ipcRenderer.on(IPC_CHANNELS.MCP_CALL, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MCP_CALL, handler);
    },
    respond: (callId: string, result: unknown) => ipcRenderer.invoke(IPC_CHANNELS.MCP_RESULT, callId, result),
    onCancel: (callback: (callId: string) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, callId: string) => callback(callId);
      ipcRenderer.on(IPC_CHANNELS.MCP_CANCEL, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MCP_CANCEL, handler);
    },
    exec: (callId: string, config: unknown, command: string, timeoutSeconds: number, stdin?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.MCP_EXEC, callId, config, command, timeoutSeconds, stdin),
    onExecOutput: (callback: (callId: string, text: string) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, callId: string, text: string) => callback(callId, text);
      ipcRenderer.on(IPC_CHANNELS.MCP_EXEC_OUTPUT, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MCP_EXEC_OUTPUT, handler);
    },
    stopExec: (callId: string) => ipcRenderer.invoke(IPC_CHANNELS.MCP_EXEC_STOP, callId),
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);

export type ElectronAPI = typeof api;
