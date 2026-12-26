const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'];
const SHORT_HOSTS = ['youtu.be', 'www.youtu.be'];

// Lo usan el backend y el frontend: así los dos aceptan siempre los mismos enlaces.
export function isValidYouTubeUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const text = url.trim();
  const full = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  // El dominio se mira tal cual está escrito: URL() arregla cosas (\, %xx) que yt-dlp leería distinto
  const host = full.split(/[/?#]/)[2].toLowerCase();
  const short = SHORT_HOSTS.includes(host);
  if (!short && !YOUTUBE_HOSTS.includes(host)) return false;
  const { pathname, searchParams } = new URL(full);
  if (short) return /^\/[\w-]+/.test(pathname);
  if (pathname === '/watch') return /^[\w-]+/.test(searchParams.get('v') ?? '');
  return host !== 'music.youtube.com' && /^\/(shorts|live)\/[\w-]+/.test(pathname);
}
