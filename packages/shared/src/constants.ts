export const APP_NAME = 'Magic Term';
export const APP_VERSION = '0.1.0';

export const DEFAULT_SSH_PORT = 22;
export const DEFAULT_SFTP_PORT = 22;
export const DEFAULT_FTP_PORT = 21;

export const PBKDF2_ITERATIONS = 100000;
export const PBKDF2_KEY_LENGTH = 256;
export const ENCRYPTION_ALGORITHM = 'AES-GCM';

export const MASTER_PASSWORD_MIN_LENGTH = 12;

export const SCRYPT_N = 32768;
export const SCRYPT_R = 8;
export const SCRYPT_P = 1;
export const SCRYPT_SALT_LENGTH = 16;
export const SCRYPT_KEY_LENGTH = 32;
export const SCRYPT_MAX_MEM = 64 * 1024 * 1024; 

export const IPC_CHANNELS = {
  SSH_CONNECT: 'ssh:connect',
  SSH_DISCONNECT: 'ssh:disconnect',
  SSH_DATA: 'ssh:data',
  SSH_RESIZE: 'ssh:resize',
  SSH_STATUS: 'ssh:status',

  PORT_FORWARD_START: 'portForward:start',
  PORT_FORWARD_STOP: 'portForward:stop',
  PORT_FORWARD_STOP_ALL: 'portForward:stopAll',
  PORT_FORWARD_LIST: 'portForward:list',
  PORT_FORWARD_STATUS: 'portForward:status',

  MONITOR_DISCOVER: 'monitor:discover',
  MONITOR_DISCONNECT: 'monitor:disconnect',
  MONITOR_WATCH: 'monitor:watch',
  MONITOR_UNWATCH: 'monitor:unwatch',
  MONITOR_SAMPLE: 'monitor:sample',
  MONITOR_CHECK_SITES: 'monitor:checkSites',
  MONITOR_LOGS_START: 'monitor:logsStart',
  MONITOR_LOGS_STOP: 'monitor:logsStop',
  MONITOR_LOG_DATA: 'monitor:logData',
  MONITOR_LOG_END: 'monitor:logEnd',
  MONITOR_LOGS_READ: 'monitor:logsRead',
  MONITOR_ACTION: 'monitor:action',
  MONITOR_DEPLOY_START: 'monitor:deployStart',
  MONITOR_DEPLOY_EVENT: 'monitor:deployEvent',
  MONITOR_DEPLOY_ANSWER: 'monitor:deployAnswer',
  MONITOR_DEPLOY_CANCEL: 'monitor:deployCancel',

  SFTP_CONNECT: 'sftp:connect',
  SFTP_DISCONNECT: 'sftp:disconnect',
  SFTP_LIST: 'sftp:list',
  SFTP_DOWNLOAD: 'sftp:download',
  SFTP_UPLOAD: 'sftp:upload',
  SFTP_DELETE: 'sftp:delete',
  SFTP_RENAME: 'sftp:rename',
  SFTP_MKDIR: 'sftp:mkdir',
  SFTP_STAT: 'sftp:stat',
  SFTP_PROGRESS: 'sftp:progress',
  SFTP_READ_FILE: 'sftp:readFile',
  SFTP_WRITE_FILE: 'sftp:writeFile',

  LOCAL_LIST: 'local:list',
  LOCAL_GET_HOME: 'local:getHome',
  LOCAL_OPEN_FILE: 'local:openFile',
  LOCAL_REVEAL: 'local:reveal',
  
  AUTH_LOGIN: 'auth:login',
  AUTH_LOGOUT: 'auth:logout',
  AUTH_STATUS: 'auth:status',
  
  SERVERS_LIST: 'servers:list',
  SERVERS_ADD: 'servers:add',
  SERVERS_UPDATE: 'servers:update',
  SERVERS_DELETE: 'servers:delete',
  
  CRYPTO_SET_MASTER_KEY: 'crypto:setMasterKey',
  CRYPTO_ENCRYPT: 'crypto:encrypt',
  CRYPTO_DECRYPT: 'crypto:decrypt',
  CRYPTO_SAVE_MASTER_PASSWORD: 'crypto:saveMasterPassword',
  CRYPTO_GET_SAVED_MASTER_PASSWORD: 'crypto:getSavedMasterPassword',
  CRYPTO_CLEAR_SAVED_MASTER_PASSWORD: 'crypto:clearSavedMasterPassword',
  CRYPTO_CREATE_VERIFIER: 'crypto:createVerifier',
  CRYPTO_VERIFY_MASTER_PASSWORD: 'crypto:verifyMasterPassword',
  CRYPTO_SET_VERIFIER: 'crypto:setVerifier',
  CRYPTO_GET_VERIFIER: 'crypto:getVerifier',
  CRYPTO_CHECK_VERIFIER: 'crypto:checkVerifier',

  LOCAL_VAULT_STATUS: 'localVault:status',
  LOCAL_VAULT_SET_MODE: 'localVault:setMode',
  LOCAL_VAULT_CREATE: 'localVault:create',
  LOCAL_VAULT_UNLOCK: 'localVault:unlock',
  LOCAL_VAULT_OPEN: 'localVault:open',
  LOCAL_VAULT_REPLACE: 'localVault:replace',
  LOCAL_VAULT_LOCK: 'localVault:lock',
  LOCAL_VAULT_DELETE: 'localVault:delete',

  SECURE_STORAGE_GET: 'secureStorage:get',
  SECURE_STORAGE_SET: 'secureStorage:set',
  SECURE_STORAGE_REMOVE: 'secureStorage:remove',

  CLIPBOARD_WRITE: 'clipboard:write',
  CLIPBOARD_READ: 'clipboard:read',

  PROXY_GET: 'proxy:get',
  PROXY_SET: 'proxy:set',
  PROXY_TEST: 'proxy:test',

  TERMINAL_SETTINGS_GET: 'terminalSettings:get',
  TERMINAL_SETTINGS_SET: 'terminalSettings:set',

  AI_SETTINGS_GET: 'aiSettings:get',
  AI_SETTINGS_SET: 'aiSettings:set',
  AI_COMPLETE: 'aiSettings:complete',
  AI_CANCEL: 'aiSettings:cancel',
  AI_DELTA: 'aiSettings:delta',

  MCP_SETTINGS_GET: 'mcp:settingsGet',
  MCP_SETTINGS_SET: 'mcp:settingsSet',
  MCP_CLIENT_CONFIG: 'mcp:clientConfig',
  MCP_CALL: 'mcp:call',
  MCP_RESULT: 'mcp:result',
  MCP_EXEC: 'mcp:exec',
  MCP_EXEC_OUTPUT: 'mcp:execOutput',
  MCP_EXEC_STOP: 'mcp:execStop',
  MCP_CANCEL: 'mcp:cancel',
  MCP_STATUS: 'mcp:status',
  MCP_STATUS_GET: 'mcp:statusGet',
  MCP_DISCONNECT: 'mcp:disconnect',
  MCP_APPROVE_ALL: 'mcp:approveAll',
  MCP_TOAST: 'mcp:toast',
  MCP_TOAST_CHOICE: 'mcp:toastChoice',
  AI_VERIFY: 'aiSettings:verify',

  SSH_CONFIG_IMPORT: 'sshConfig:import',
} as const;

export const STORAGE_KEYS = {
  MASTER_KEY_HASH: 'masterKeyHash',
  MASTER_KEY_VERIFIER: 'masterKeyVerifier',
  SUPABASE_SESSION: 'supabaseSession',
  SAVED_MASTER_PASSWORD: 'savedMasterPassword',
  PROXY_CONFIG: 'proxyConfig',
  PROXY_CONFIG_ENCRYPTED: 'proxyConfigEncrypted',
  TERMINAL_SETTINGS: 'terminalSettings',
  SSH_KNOWN_HOSTS: 'sshKnownHosts',
  LOCAL_ONLY: 'localOnly',
  AI_ASSISTANT: 'aiAssistant',
  MCP: 'mcp',
} as const;
