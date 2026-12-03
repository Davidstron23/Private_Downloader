import { spawn, ChildProcess } from 'child_process';
import path from 'path';

// Se lanza cuando el usuario cancela una descarga o conversión en curso.
export class CancelledError extends Error {
  constructor() {
    super('Cancelado');
    this.name = 'CancelledError';
  }
}

// En Windows yt-dlp lanza ffmpeg como hijo: child.kill() solo mataría al padre,
// así que se usa taskkill /T para acabar con todo el árbol.
export function killTreeCommand(
  platform: NodeJS.Platform,
  pid: number,
): { command: string; args: string[] } | null {
  if (platform !== 'win32') return null;
  return { command: 'taskkill', args: ['/PID', String(pid), '/T', '/F'] };
}

export function killTree(child: ChildProcess): void {
  if (child.pid === undefined) {
    child.kill();
    return;
  }
  const cmd = killTreeCommand(process.platform, child.pid);
  if (!cmd) {
    child.kill('SIGKILL');
    return;
  }
  const killer = spawn(cmd.command, cmd.args, { windowsHide: true, stdio: 'ignore' });
  killer.on('error', () => {});
}

// Ficheros que yt-dlp deja a medias por cada ruta que estaba escribiendo.
export function partialFiles(written: string[], dirListing: (dir: string) => string[]): string[] {
  const result = new Set<string>();
  for (const p of written) {
    const dir = path.dirname(p);
    const base = path.basename(p);
    const ext = path.extname(p);
    result.add(p);
    result.add(`${p}.part`);
    result.add(`${p}.ytdl`);
    result.add(path.join(dir, `${path.basename(p, ext)}.temp${ext}`));
    for (const name of dirListing(dir)) {
      if (name.startsWith(`${base}.part-Frag`)) result.add(path.join(dir, name));
    }
  }
  return [...result];
}
