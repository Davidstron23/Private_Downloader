import { app, BrowserWindow, dialog, Menu } from 'electron';
import path from 'path';

const FRONTEND_DIR = path.join(__dirname, '..', '..', 'frontend', 'dist');
const TOOLS_DIR = path.join(__dirname, '..', '..', 'desktop', 'tools');
const ICON = path.join(__dirname, '..', '..', 'docs', 'brand', 'icon.ico');

let win: BrowserWindow | null = null;
let closeServer: (() => Promise<void>) | undefined;

async function start(): Promise<void> {
  process.env.DOWNLOADS_DIR ||= path.join(app.getPath('music'), 'Private Downloader');
  // Las herramientas incluidas en la app, por delante de las que haya instaladas.
  process.env.PATH = `${TOOLS_DIR}${path.delimiter}${process.env.PATH}`;
  // Se importa aquí porque el backend lee el entorno al cargarse.
  const { startServer } = await import('../backend/server');
  // Puerto fijo si se puede: el tema se guarda por dirección y se perdería al cambiarla.
  const { port, close } = await startServer({ port: 3007, frontendDir: FRONTEND_DIR });
  closeServer = close;
  await app.whenReady();
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 400,
    minHeight: 600,
    icon: ICON,
    backgroundColor: '#081615',
  });
  win.on('closed', () => {
    win = null;
  });
  await win.loadURL(`http://127.0.0.1:${port}`);
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', async () => {
    // Con tope, para que un proceso atascado no deje la app viva sin ventana.
    await Promise.race([closeServer?.(), new Promise((resolve) => setTimeout(resolve, 5000))]);
    app.quit();
  });
  start().catch((err: Error) => {
    dialog.showErrorBox('Private Downloader no pudo arrancar', err.message);
    app.quit();
  });
} else {
  app.quit();
}
