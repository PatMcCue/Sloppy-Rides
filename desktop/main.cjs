// Sloppy Rides as a desktop app (for Steam): the built web game in its own window, with its own copy of Chrome.
// The game is served from app://game, a fixed address, so its saves are always found again.
const { app, BrowserWindow, protocol, net, ipcMain, session, shell } = require('electron');
const path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');

const WEB = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, '..', 'dist');
const NINTENDO = 0x057e;
app.setName('Sloppy Rides');
if (process.env.SLOPPY_DATA) app.setPath('userData', process.env.SLOPPY_DATA); // tests: a throwaway save folder
app.commandLine.appendSwitch('force_high_performance_gpu'); // laptops with two graphics chips: use the fast one
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

// The save, as one plain file: Steam Auto-Cloud can carry it between computers with no code of ours.
const saveFile = () => path.join(app.getPath('userData'), 'save', 'sloppy-rides.json');
const readSave = () => {
  for (const f of [saveFile(), saveFile() + '.bak']) try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* missing or cut short: try the spare */ }
  return null;
};
ipcMain.on('save:read', e => { e.returnValue = readSave(); });
ipcMain.on('save:write', (e, data) => {
  const f = saveFile();
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f + '.tmp', JSON.stringify(data));
    if (fs.existsSync(f)) fs.copyFileSync(f, f + '.bak');
    fs.renameSync(f + '.tmp', f); // whole file or nothing, even if the power goes
  } catch (err) { console.error('save failed', err); }
  e.returnValue = true;
});

app.whenReady().then(() => {
  protocol.handle('app', req => {
    const rel = decodeURIComponent(new URL(req.url).pathname);
    const file = path.normalize(path.join(WEB, rel === '/' ? 'index.html' : rel));
    if (!file.startsWith(WEB + path.sep)) return new Response('no', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });

  // Controllers: a browser makes the player pick a USB pad from a list. Here a Nintendo pad is simply allowed.
  const ses = session.defaultSession, ours = o => typeof o === 'string' && o.startsWith('app://game');
  const pad = d => d?.vendorId === NINTENDO;
  ses.setPermissionCheckHandler((wc, perm, origin) => ours(origin) && ['hid', 'usb', 'fullscreen', 'pointerLock', 'gamepad'].includes(perm));
  ses.setPermissionRequestHandler((wc, perm, ok) => ok(['fullscreen', 'pointerLock'].includes(perm)));
  ses.setDevicePermissionHandler(d => ours(d.origin) && pad(d.device));
  ses.on('select-hid-device', (e, d, ok) => { e.preventDefault(); ok(d.deviceList.find(pad)?.deviceId); });
  ses.on('select-usb-device', (e, d, ok) => { e.preventDefault(); ok(d.deviceList.find(pad)?.deviceId); });

  const win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 800, minHeight: 500, backgroundColor: '#140d18', autoHideMenuBar: true, fullscreen: !process.env.SLOPPY_WINDOWED,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false, spellcheck: false },
  });
  win.setMenu(null);
  win.webContents.on('before-input-event', (e, k) => {
    if (k.type === 'keyDown' && (k.key === 'F11' || (k.key === 'Enter' && k.alt))) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  // links open in the player's own browser, never inside the game
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://game')) e.preventDefault(); });
  win.loadURL('app://game/index.html');
});
app.on('window-all-closed', () => app.quit());
