import { useState, useRef, DragEvent, ChangeEvent } from 'react';
import { parseFileForUrls } from '../utils/fileParser';

interface UrlInputProps {
  urlText: string;
  onUrlTextChange: (text: string) => void;
}

interface FileInfoState {
  name: string;
  urlCount: number;
}

export default function UrlInput({ urlText, onUrlTextChange }: UrlInputProps) {
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [fileInfo, setFileInfo] = useState<FileInfoState | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = async (file: File): Promise<void> => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['csv', 'xlsx', 'xls'].includes(ext)) {
      setFileError('Only CSV and Excel files are supported');
      return;
    }

    try {
      const urls = await parseFileForUrls(file);
      setFileInfo({ name: file.name, urlCount: urls.length });
      setFileError(null);

      if (urls.length > 0) {
        const currentUrls = urlText.trim();
        const newText = currentUrls ? currentUrls + '\n' + urls.join('\n') : urls.join('\n');
        onUrlTextChange(newText);
      } else {
        setFileError('No YouTube URLs found in the file');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setFileError(message);
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>): Promise<void> => {
    e.preventDefault();
    setIsDragOver(false);
    setFileError(null);
    const file = e.dataTransfer.files[0];
    if (file) await processFile(file);
  };

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (file) await processFile(file);
    e.target.value = '';
  };

  const urlCount = urlText.trim()
    ? urlText
        .trim()
        .split(/[\n]+/)
        .filter((l) => l.trim().length > 0).length
    : 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-display text-slate-700 dark:text-zinc-500 uppercase tracking-wider font-semibold">
          YouTube URLs
        </label>
        {urlCount > 0 && (
          <span className="text-xs font-display text-accent-700 dark:text-accent-500/70 font-bold">
            {urlCount} URL{urlCount !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      <textarea
        value={urlText}
        onChange={(e: ChangeEvent<HTMLTextAreaElement>) => onUrlTextChange(e.target.value)}
        placeholder={`Paste YouTube URLs here (one per line)...\n\nhttps://www.youtube.com/watch?v=...\nhttps://youtu.be/...\nhttps://music.youtube.com/watch?v=...`}
        rows={6}
        className="
          w-full
          bg-white dark:bg-surface-800
          border-2 border-surface-light-500 dark:border dark:border-surface-700
          rounded-lg px-4 py-3 text-sm
          text-slate-900 dark:text-zinc-200
          font-mono
          placeholder:text-slate-500 dark:placeholder:text-zinc-600
          focus:outline-none
          focus:border-accent-600 dark:focus:border-accent-500/50
          focus:ring-2 focus:ring-accent-400 dark:focus:ring-accent-500/20
          resize-y min-h-[120px]
          transition-all
          shadow-sm
        "
      />

      <div
        onDragOver={(e: DragEvent<HTMLDivElement>) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`
          relative flex flex-col items-center justify-center gap-2
          border-2 border-dashed rounded-lg py-6 px-4
          cursor-pointer transition-all duration-200
          ${
            isDragOver
              ? 'border-accent-600 dark:border-accent-500 bg-accent-200 dark:bg-accent-500/5 scale-[1.01]'
              : 'border-surface-light-500 dark:border-surface-700 hover:border-accent-500 dark:hover:border-surface-600 bg-slate-50 dark:bg-surface-900/50'
          }
        `}
      >
        <svg
          className={`w-8 h-8 ${isDragOver ? 'text-accent-600 dark:text-accent-400' : 'text-slate-500 dark:text-zinc-600'} transition-colors`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
          />
        </svg>

        <div className="text-center">
          <p
            className={`text-sm font-medium ${isDragOver ? 'text-accent-700 dark:text-accent-400' : 'text-slate-700 dark:text-zinc-400'}`}
          >
            {isDragOver ? 'Drop file here' : 'Drag a CSV or Excel file, or click to browse'}
          </p>
          <p className="text-xs text-slate-600 dark:text-zinc-600 mt-1">
            Supports .csv, .xlsx, .xls — URLs are extracted automatically
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={handleFileSelect}
          className="hidden"
        />
      </div>

      {fileInfo && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-accent-200 dark:bg-accent-500/5 border-2 border-accent-600 dark:border dark:border-accent-500/20 text-sm">
          <svg
            className="w-4 h-4 text-accent-700 dark:text-accent-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <span className="text-accent-800 dark:text-accent-400/80">
            <strong>{fileInfo.name}</strong> — {fileInfo.urlCount} URL
            {fileInfo.urlCount !== 1 ? 's' : ''} found
          </span>
        </div>
      )}

      {fileError && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-100 dark:bg-danger/5 border-2 border-red-600 dark:border dark:border-danger/20 text-sm text-red-800 dark:text-danger/80">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          {fileError}
        </div>
      )}
    </div>
  );
}
