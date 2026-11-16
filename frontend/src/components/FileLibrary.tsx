import { useState, useEffect } from 'react';

interface FileItem {
  filename: string;
  path: string;
  format: string;
  size: number;
  sizeFormatted: string;
  createdAt: string;
}

interface FileLibraryProps {
  refreshTrigger: number;
}

export default function FileLibrary({ refreshTrigger }: FileLibraryProps) {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchFiles = async (): Promise<void> => {
      try {
        const res = await fetch('/api/files');
        const data: FileItem[] = await res.json();
        setFiles(data);
      } catch (err) {
        console.error('Failed to fetch files:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchFiles();
  }, [refreshTrigger]);

  const deleteFile = async (file: FileItem): Promise<void> => {
    if (!window.confirm(`Delete ${file.filename}?`)) return;

    try {
      await fetch(`/api/files?path=${encodeURIComponent(file.path)}`, {
        method: 'DELETE',
      });
      setFiles((prev) => prev.filter((f) => f.path !== file.path));
    } catch (err) {
      console.error('Failed to delete file:', err);
    }
  };

  if (loading) {
    return (
      <div className="text-center py-8 text-slate-600 dark:text-zinc-600 text-sm font-medium">
        Loading files...
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <div className="text-center py-8">
        <svg
          className="w-12 h-12 mx-auto text-slate-400 dark:text-zinc-700 mb-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1}
            d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
          />
        </svg>
        <p className="text-slate-600 dark:text-zinc-600 text-sm font-medium">No files yet</p>
        <p className="text-slate-500 dark:text-zinc-700 text-xs mt-1">
          Downloaded audio will appear here
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-display text-slate-700 dark:text-zinc-500 uppercase tracking-wider font-semibold">
          Library
        </h3>
        <span className="text-xs text-slate-700 dark:text-zinc-600 font-bold">
          {files.length} file{files.length !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        {files.map((file) => (
          <div
            key={file.path}
            className="
              group flex items-center gap-3
              bg-white dark:bg-surface-900
              hover:bg-surface-light-200 dark:hover:bg-surface-800
              border-2 border-surface-light-500 dark:border dark:border-surface-700
              hover:border-accent-600 dark:hover:border-surface-600
              shadow-sm
              rounded-lg px-4 py-3
              transition-all duration-200
            "
          >
            <div className="flex-shrink-0 w-8 h-8 rounded-md bg-accent-200 dark:bg-accent-500/10 border-2 border-accent-600 dark:border dark:border-accent-500/20 flex items-center justify-center">
              <svg
                className="w-4 h-4 text-accent-800 dark:text-accent-500/60"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
                />
              </svg>
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-900 dark:text-zinc-300 truncate font-medium">
                {file.filename}
              </p>
              <p className="text-xs text-slate-600 dark:text-zinc-600">
                {file.format} · {file.sizeFormatted}
              </p>
            </div>

            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <a
                href={`/api/download?path=${encodeURIComponent(file.path)}`}
                download
                className="p-2 rounded-md hover:bg-accent-200 dark:hover:bg-accent-500/10 text-slate-500 dark:text-zinc-500 hover:text-accent-700 dark:hover:text-accent-500 transition-colors"
                title="Download"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                  />
                </svg>
              </a>
              <button
                onClick={() => deleteFile(file)}
                className="p-2 rounded-md hover:bg-red-200 dark:hover:bg-danger/10 text-slate-500 dark:text-zinc-500 hover:text-red-700 dark:hover:text-danger transition-colors"
                title="Delete"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                  />
                </svg>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
