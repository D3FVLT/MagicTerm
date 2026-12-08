import { contextBridge, ipcRenderer } from 'electron';
import { TOAST_CHANNELS, type McpToast } from '../common/mcp-status';

contextBridge.exposeInMainWorld('toast', {
  onShow: (callback: (toast: McpToast) => void) => {
    ipcRenderer.on(TOAST_CHANNELS.show, (_event: Electron.IpcRendererEvent, toast: McpToast) => callback(toast));
  },
  answer: (id: string, choice: 'run' | 'deny' | 'open') => ipcRenderer.send(TOAST_CHANNELS.answer, id, choice),
});
