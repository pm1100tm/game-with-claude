// 앱 아이콘 생성: electron tools/icon.js → build/icon.png
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
app.setPath('userData', path.join(app.getPath('temp'), 'apt-icon'));
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false }); await w.loadFile(path.join(__dirname, '../src/index.html'));
  const u = await w.webContents.executeJavaScript(`(()=>{const [a,x]=G.cv(64,64),[l,y]=G.cv(64,64);x.fillStyle='#38406a';x.fillRect(0,0,64,64);x.fillStyle='#dc8a72';x.fillRect(0,40,64,24);x.fillStyle='#7a5a80';x.fillRect(0,30,64,10);G.drawApt(x,y,4,14,24,60,{...G.THEMES[0],uw:12,fl:12},'',3);G.drawApt(x,y,36,8,26,66,{...G.THEMES[5],uw:10,fl:10},'',9);x.drawImage(l,0,0);x.drawImage(G.portrait(G.PLAYER_LOOKS[0],'happy'),13,27);
    const [o,z]=G.cv(1024,1024);z.beginPath();z.roundRect(84,84,856,856,190);z.clip();z.drawImage(a,84,84,856,856);return o.toDataURL()})()`);
  fs.writeFileSync(path.join(__dirname, '../build/icon.png'), Buffer.from(u.split(',')[1], 'base64')); app.exit(0);
});
