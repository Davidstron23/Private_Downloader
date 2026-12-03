import type { DownloadItem } from './hooks/useSocket';

const ACTIVE_PHASES: DownloadItem['phase'][] = ['pending', 'starting', 'downloading', 'converting'];

// Al cancelar la cola, lo que seguía en curso o en espera pasa a "cancelado".
export function markCancelled(items: Map<string, DownloadItem>): Map<string, DownloadItem> {
  const next = new Map<string, DownloadItem>();
  for (const [url, item] of items) {
    next.set(url, ACTIVE_PHASES.includes(item.phase) ? { ...item, phase: 'cancelled' } : item);
  }
  return next;
}
