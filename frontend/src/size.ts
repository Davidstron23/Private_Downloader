// Mismo formato que formatBytes del backend ("512 B", "1,5 KB", "5,25 MB").
export function formatSize(bytes: number): string {
  if (!(bytes > 0)) return '0 B';
  const k = 1024;
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const value = parseFloat((bytes / Math.pow(k, i)).toFixed(2));
  return `${String(value).replace('.', ',')} ${units[i]}`;
}
