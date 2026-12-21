import { app, BrowserWindow, dialog, Menu } from 'electron';
import path from 'path';
import { startServer } from '../backend/server';

const FRONTEND_DIR = path.join(__dirname, '..', '..', 'frontend', 'dist');
const ICON = path.join(__dirname, '..', '..', 'docs', 'brand', 'icon.ico');

let win: BrowserWindow | null = null;

async function start(): Promise<void> {
  // Puerto fijo si se puede: el tema se guarda por dirección y se perdería al cambiarla.
  const { port } = await startServer({ port: 3007, frontendDir: FRONTEND_DIR });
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
  await win.loadURL(`http://localhost:${port}`);
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  start().catch((err: Error) => {
    dialog.showErrorBox('Private Downloader no pudo arrancar', err.message);
    app.quit();
  });
} else {
  app.quit();
}
