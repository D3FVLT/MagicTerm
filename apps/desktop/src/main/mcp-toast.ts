import { BrowserWindow, IpcMain, screen } from 'electron';
import { join } from 'path';
import { IPC_CHANNELS } from '@magicterm/shared';
import { TOAST_CHANNELS, type McpToast } from '../common/mcp-status';

const WIDTH = 380;
const HEIGHT = 216;
const MARGIN = 16;

/** Text only goes in through textContent, so nothing a client sends can become markup. */
const PAGE = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<style>
html,body{margin:0;height:100%;background:transparent;font:13px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;overflow:hidden;user-select:none}
.box{box-sizing:border-box;height:100%;display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:12px;border:1px solid var(--border);background:var(--surface);color:var(--fg)}
.who{color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.who b{color:var(--fg);font-weight:500}
pre{flex:1;min-height:0;margin:0;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg);font:12px ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;word-break:break-word;overflow:hidden}
.risky pre{border-color:var(--warning)}.warn{display:none;color:var(--warning);font-size:12px}.risky .warn{display:block}
.row{display:flex;align-items:center;gap:6px}.more{flex:1;color:var(--muted);font-size:12px}
button{font:inherit;font-size:12px;padding:5px 12px;border-radius:7px;border:0;cursor:pointer;background:var(--button);color:var(--fg)}
#run{background:var(--accent);color:var(--accent-fg)}.risky #run{background:var(--danger);color:#fff}
</style></head><body><div class="box" id="box">
<div class="who" id="who"></div><pre id="cmd"></pre><div class="warn">This can change or delete things on the server.</div>
<div class="row"><span class="more" id="more"></span><button id="open">Open</button><button id="deny">Deny</button><button id="run">Run</button></div>
</div><script>
let id='';
const $=(x)=>document.getElementById(x);
window.toast.onShow((t)=>{
  id=t.id;
  for(const [k,v] of Object.entries(t.colors)) document.documentElement.style.setProperty('--'+k,v);
  $('who').textContent='';
  const b=document.createElement('b');b.textContent=t.client;
  $('who').append(b,' wants to run this on ',Object.assign(document.createElement('b'),{textContent:t.server}));
  $('cmd').textContent=t.command;
  $('more').textContent=t.waiting>1?(t.waiting-1)+' more waiting':'';
  $('box').classList.toggle('risky',t.risky);
});
for(const c of ['run','deny','open']) $(c).onclick=()=>id&&window.toast.answer(id,c);
</script></body></html>`;

let window: BrowserWindow | null = null;
let current: McpToast | null = null;
let ready: Promise<void> | null = null;

function create(): BrowserWindow {
  const next = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: true,
    webPreferences: {
      preload: join(__dirname, '../preload/toast.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  next.setAlwaysOnTop(true, 'floating');
  next.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  next.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  next.webContents.on('will-navigate', (event) => event.preventDefault());
  next.on('closed', () => {
    window = null;
    ready = null;
  });
  ready = next.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(PAGE)}`);
  return next;
}

/** Shows an approval in the corner of the screen without bringing MagicTerm to the front. */
export async function showToast(toast: McpToast): Promise<void> {
  current = toast;
  window ??= create();
  await ready;
  if (!window || current !== toast) return;
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  window.setBounds({ x: area.x + area.width - WIDTH - MARGIN, y: area.y + area.height - HEIGHT - MARGIN, width: WIDTH, height: HEIGHT });
  window.webContents.send(TOAST_CHANNELS.show, toast);
  window.showInactive();
}

/** The toast is a window too; code looking for the app window must skip it. */
export function isToastWindow(candidate: BrowserWindow): boolean {
  return candidate === window;
}

export function hideToast(id?: string): void {
  if (id && current?.id !== id) return;
  current = null;
  window?.hide();
}

export function closeToast(): void {
  window?.destroy();
  window = null;
}

export function setupToastHandlers(ipcMain: IpcMain, main: () => BrowserWindow | null): void {
  ipcMain.on(TOAST_CHANNELS.answer, (event, id: unknown, choice: unknown) => {
    if (!window || event.sender !== window.webContents || typeof id !== 'string' || id !== current?.id) return;
    if (choice !== 'run' && choice !== 'deny' && choice !== 'open') return;
    const target = main();
    hideToast();
    if (!target) return;
    if (choice === 'open') {
      if (target.isMinimized()) target.restore();
      target.show();
      target.focus();
    }
    target.webContents.send(IPC_CHANNELS.MCP_TOAST_CHOICE, id, choice);
  });
}
