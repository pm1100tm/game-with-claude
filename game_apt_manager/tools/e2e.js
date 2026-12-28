// 실제 화면에서 도는지 확인하는 자동 점검. electron tools/e2e.js → shots/ 에 화면 저장
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
const out = path.join(__dirname, '../shots'); fs.mkdirSync(out, { recursive: true });
app.setPath('userData', path.join(app.getPath('temp'), 'apt-e2e-' + process.pid));
const wait = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 1280, height: 720, useContentSize: true, show: false, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false, offscreen: false } });
  let errs = 0; w.webContents.on('console-message', e => { if (e.level === 'error' || e.level === 'warning') { errs++; console.log('[콘솔]', e.message, e.lineNumber, e.sourceId); } });
  await w.loadFile(path.join(__dirname, '../src/index.html')); await wait(900);
  const js = c => w.webContents.executeJavaScript(`(async()=>{${c}})()`).catch(e => { errs++; console.log('[실패]', c.slice(0, 90), e.message); });
  const shot = async n => { fs.writeFileSync(path.join(out, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
  const key = async (k, code) => { await js(`dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(k)},code:${JSON.stringify(code || k)},bubbles:true}));dispatchEvent(new KeyboardEvent('keyup',{key:${JSON.stringify(k)},code:${JSON.stringify(code || k)}}))`); };
  const talk = async () => { for (let i = 0; i < 40; i++) { if (!await js(`return !!document.querySelector('.say')`)) return; await key(' '); await wait(40); } };
  require('./e2e-steps.js')({ js, shot, key, talk, wait, fail: m => { errs++; console.log('[실패]', m); } }).catch(e => { errs++; console.log(e); }).finally(() => { console.log(errs ? `문제 ${errs}건` : '화면 점검 통과'); app.exit(errs ? 1 : 0); });
});
