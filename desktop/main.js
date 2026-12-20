// La Mies para la computadora (Mac y Windows).
// Es una ventana propia que abre la misma app de la web, así siempre está al día sin volver a instalar.
// La sesión queda guardada en la computadora, igual que en el navegador.
// Lo que suma sobre el navegador: el modo presentación manda la pantalla de salida (o la de escenario)
// al proyector o a la tele que se elija, en pantalla completa, sin pedir permisos.
const { app, BrowserWindow, Menu, shell, session, screen, ipcMain, powerSaveBlocker } = require('electron');
const path = require('path');

// Que los videos de la pantalla de salida suenen solos (sin que alguien toque la tele). El sonido sale por donde
// la computadora tenga elegido (Configuración → Sonido → Salida).
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const APP_URL = 'https://10xchurch-coder.github.io/la-mies/';
const APP_ORIGIN = new URL(APP_URL).origin;
const APP_PATH = new URL(APP_URL).pathname;
// Lo que la app necesita cargar además de sí misma (base de datos, mapas, fotos, videos) se abre adentro;
// cualquier otro enlace (WhatsApp, la web de la iglesia, Google Maps) se abre en el navegador de siempre.
const isApp = (url) => {
  try {
    const u = new URL(url);
    return u.origin === APP_ORIGIN && u.pathname.startsWith(APP_PATH);
  } catch {
    return false;
  }
};
// Las ventanas del modo presentación que van al proyector o a la pantalla de los que cantan.
const isOutput = (url) => isApp(url) && /\/presentar\/(salida|escenario)\b/.test(new URL(url).pathname);
const external = (url) => { if (/^(https?:|mailto:|tel:|whatsapp:)/i.test(url)) shell.openExternal(url); };

let win = null;
const outputs = new Set();
const pendingPlace = []; // a qué pantalla va cada ventana de salida que se está abriendo
let awake = null; // que la computadora no apague la pantalla mientras haya una salida abierta

const webPreferences = {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  spellcheck: true,
  preload: path.join(__dirname, 'preload.js'),
};

/** "left=1920,top=0,fullscreen=yes" -> { left: 1920, top: 0, fullscreen: 'yes' } */
function parseFeatures(features) {
  const out = {};
  for (const part of String(features || '').split(',')) {
    const [k, v] = part.split('=').map((x) => (x || '').trim());
    if (k) out[k.toLowerCase()] = v ?? '';
  }
  return out;
}

function guard(wc) {
  // Que la ventana no se vaya a otro sitio.
  wc.on('will-navigate', (e, url) => {
    if (isApp(url) || url.startsWith('file:')) return;
    e.preventDefault();
    external(url);
  });
}

function keepAwake() {
  if (outputs.size && awake === null) awake = powerSaveBlocker.start('prevent-display-sleep');
  if (!outputs.size && awake !== null) { powerSaveBlocker.stop(awake); awake = null; }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    title: 'La Mies',
    backgroundColor: '#FFFFFF',
    show: false,
    webPreferences,
  });
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; });

  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url, features }) => {
    // La pantalla de salida y la de escenario: ventana aparte, en la pantalla que se eligió.
    if (isOutput(url)) {
      const f = parseFeatures(features);
      const left = Number(f.left); const top = Number(f.top);
      const chosen = Number.isFinite(left) && Number.isFinite(top) && f.left !== undefined
        ? screen.getDisplayNearestPoint({ x: left, y: top }) : null;
      const full = !!chosen && chosen.id !== screen.getDisplayMatching(win.getBounds()).id;
      const b = chosen ? chosen.bounds : null;
      // La pantalla elegida se guarda para ubicar la ventana apenas se crea (ver did-create-window): en la Mac, crearla ya en
      // pantalla completa la mandaba a veces a la pantalla equivocada.
      pendingPlace.push({ display: chosen, full });
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          title: 'La Mies — pantalla',
          backgroundColor: '#000000',
          autoHideMenuBar: true,
          ...(b ? { x: b.x, y: b.y, width: b.width, height: b.height } : { width: 1280, height: 720 }),
          webPreferences,
        },
      };
    }
    // Otros enlaces de la app que piden ventana nueva: adentro, en la misma ventana.
    if (isApp(url)) { wc.loadURL(url); return { action: 'deny' }; }
    external(url);
    return { action: 'deny' };
  });
  wc.on('did-create-window', (child, details) => {
    outputs.add(child);
    const place = isOutput(details.url) ? pendingPlace.shift() : null;
    if (place && place.display) {
      // Primero a la pantalla elegida, después pantalla completa ahí mismo.
      child.setBounds(place.display.bounds);
      const goFull = () => {
        if (!place.full || child.isDestroyed()) return;
        child.setBounds(place.display.bounds);
        if (process.platform === 'darwin') child.setSimpleFullScreen(true); // sin la animación ni un escritorio aparte
        else child.setFullScreen(true);
      };
      if (child.isVisible()) setTimeout(goFull, 150); else child.once('show', () => setTimeout(goFull, 150));
    }
    keepAwake();
    guard(child.webContents);
    child.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
    // Esc sale de pantalla completa (la ventana no tiene barra en el proyector).
    child.webContents.on('before-input-event', (_e, input) => {
      if (input.type !== 'keyDown' || input.key !== 'Escape') return;
      if (child.isSimpleFullScreen()) child.setSimpleFullScreen(false);
      else if (child.isFullScreen()) child.setFullScreen(false);
    });
    child.on('closed', () => { outputs.delete(child); keepAwake(); });
  });
  guard(wc);
  // Sin internet: una página propia con un botón para reintentar.
  wc.on('did-fail-load', (_e, code, _desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3: carga cancelada (no es un error)
    if (isApp(url)) wc.loadFile(path.join(__dirname, 'sin-conexion.html'));
  });

  wc.loadURL(APP_URL);
}

// Las pantallas conectadas, con el mismo formato que usa Chrome (Window Management API),
// para que la app pregunte en cuál mostrar la presentación.
ipcMain.handle('lamies:screens', (e) => {
  const from = BrowserWindow.fromWebContents(e.sender);
  const current = from ? screen.getDisplayMatching(from.getBounds()) : screen.getPrimaryDisplay();
  const primary = screen.getPrimaryDisplay();
  const all = screen.getAllDisplays();
  return {
    current: current.id,
    screens: all.map((d, i) => ({
      id: d.id,
      label: d.label || (d.id === primary.id ? 'Pantalla principal' : `Pantalla ${i + 1}`),
      isPrimary: d.id === primary.id,
      left: d.bounds.x, top: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
      availLeft: d.workArea.x, availTop: d.workArea.y, availWidth: d.workArea.width, availHeight: d.workArea.height,
    })),
  };
});

function buildMenu() {
  const mac = process.platform === 'darwin';
  const template = [
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'Archivo', submenu: [mac ? { role: 'close', label: 'Cerrar ventana' } : { role: 'quit', label: 'Salir' }] },
    { label: 'Edición', submenu: [
      { role: 'undo', label: 'Deshacer' }, { role: 'redo', label: 'Rehacer' }, { type: 'separator' },
      { role: 'cut', label: 'Cortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Pegar' }, { role: 'selectAll', label: 'Seleccionar todo' },
    ] },
    { label: 'Ver', submenu: [
      { label: 'Inicio', accelerator: 'CmdOrCtrl+Shift+H', click: () => win && win.webContents.loadURL(APP_URL) },
      { label: 'Modo presentación', accelerator: 'CmdOrCtrl+Shift+P', click: () => win && win.webContents.loadURL(new URL('presentar', APP_URL).toString()) },
      { label: 'Atrás', accelerator: 'CmdOrCtrl+[', click: () => win && win.webContents.canGoBack() && win.webContents.goBack() },
      { label: 'Adelante', accelerator: 'CmdOrCtrl+]', click: () => win && win.webContents.canGoForward() && win.webContents.goForward() },
      { role: 'reload', label: 'Actualizar' }, { type: 'separator' },
      { role: 'zoomIn', label: 'Agrandar' }, { role: 'zoomOut', label: 'Achicar' }, { role: 'resetZoom', label: 'Tamaño normal' }, { type: 'separator' },
      { role: 'togglefullscreen', label: 'Pantalla completa' },
    ] },
    { role: 'windowMenu', label: 'Ventana' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Una sola ventana principal de La Mies a la vez.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    // Permisos (avisos, ubicación, cámara para fotos, pantallas): solo se le dan a La Mies, a ningún otro sitio.
    const allowed = ['notifications', 'geolocation', 'media', 'clipboard-read', 'clipboard-sanitized-write', 'fullscreen', 'window-management'];
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(isApp(wc.getURL()) && allowed.includes(permission)));
    session.defaultSession.setPermissionCheckHandler((wc, permission) => !!wc && isApp(wc.getURL()) && allowed.includes(permission));
    buildMenu();
    createWindow();
    app.on('activate', () => { if (!win) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
