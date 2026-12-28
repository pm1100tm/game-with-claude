const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
if (!app.requestSingleInstanceLock()) app.quit();
let win;
function create() {
  win = new BrowserWindow({
    width: 1280, height: 748, minWidth: 960, minHeight: 568, backgroundColor: '#16222e', title: '관리소장 키우기', show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: true }
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, 'src/index.html'));
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(mac ? Menu.buildFromTemplate([
    { label: app.name, submenu: [{ role: 'about', label: '관리소장 키우기 정보' }, { type: 'separator' }, { role: 'hide', label: '가리기' }, { role: 'quit', label: '종료' }] },
    { label: '보기', submenu: [{ role: 'togglefullscreen', label: '전체 화면' }] }
  ]) : null);
  create();
});
app.on('window-all-closed', () => app.quit());
