// electron-builder lo ejecuta justo antes de comprimir la app en el .exe.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

export default async function afterPack({ appOutDir }) {
  // Bloques pequeños, que se descomprimen en paralelo: la primera apertura pasa de 12 s a unos pocos.
  process.env.ELECTRON_BUILDER_COMPRESSION_LEVEL = '3';
  process.env.ELECTRON_BUILDER_7Z_FILTER = 'OFF';

  // El mismo 7-Zip con el que comprime electron-builder. portable.nsi lo mete en el .exe.
  const require = createRequire(createRequire(import.meta.url).resolve('electron-builder'));
  const { getPath7za } = require('app-builder-lib/out/toolsets/7zip');
  const sevenZip = await getPath7za();
  fs.copyFileSync(sevenZip, 'dist/7za.exe');
  fs.copyFileSync(
    path.join(path.dirname(sevenZip), '..', 'LICENSE.txt'),
    path.join(appOutDir, 'resources', 'desktop', 'tools', '7zip-LICENSE.txt'),
  );
}
