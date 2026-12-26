// Lo usan el backend y el frontend: así los dos aceptan siempre los mismos enlaces.
export function isValidYouTubeUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const patterns: RegExp[] = [
    /^(https?:\/\/)?(www\.|m\.)?youtube\.com\/watch\?v=[\w-]+(&[\w-]+=[\w-]+)*/,
    /^(https?:\/\/)?(www\.)?youtu\.be\/[\w-]+(\?[\w-]+=[\w-]+(&[\w-]+=[\w-]+)*)*/,
    /^(https?:\/\/)?(www\.|m\.)?youtube\.com\/shorts\/[\w-]+/,
    /^(https?:\/\/)?music\.youtube\.com\/watch\?v=[\w-]+(&[\w-]+=[\w-]+)*/,
  ];
  return patterns.some((pattern) => pattern.test(url.trim()));
}
