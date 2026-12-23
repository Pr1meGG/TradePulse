import React, { useRef, useState } from 'react';
import { Notice } from '../ui/Notice';

interface FileDropzoneProps {
  onFileSelect: (file: File) => void;
  isLoading?: boolean;
  maxBytes?: number;
  selectButtonRef?: React.Ref<HTMLButtonElement>;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  onFileSelect,
  isLoading = false,
  maxBytes = 15 * 1024 * 1024,
  selectButtonRef,
}) => {
  const limit = `${Math.floor(maxBytes / 1024 / 1024)} MB`;
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateAndProcessFile = (file: File) => {
    if (isLoading) return;
    setError(null);
    const ext = file.name.match(/\.[^.]+$/)?.[0].toLowerCase();
    if (ext === '.xls') {
      setError(
        'Old .xls files cannot be read. Save the file as .xlsx or .csv and try again.'
      );
      return;
    }
    if (!ext || !['.xlsx', '.csv'].includes(ext)) {
      setError('This file type cannot be read. Choose an .xlsx or .csv file.');
      return;
    }

    if (file.size > maxBytes) {
      setError(`File size exceeds the ${limit} limit.`);
      return;
    }

    onFileSelect(file);
  };

  return (
    <section aria-labelledby="import-upload-heading" className="min-w-0 space-y-3">
      <h2 id="import-upload-heading" className="sr-only">Upload a trade file</h2>
      <div
        aria-busy={isLoading}
        onDragOver={(event) => {
          event.preventDefault();
          if (!isLoading) setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragOver(false);
          const file = event.dataTransfer.files[0];
          if (file) validateAndProcessFile(file);
        }}
        className={`flex flex-col gap-5 rounded-xl border-2 border-dashed p-6 transition-colors sm:flex-row sm:items-center sm:justify-between sm:p-8 ${
          isDragOver ? 'border-link bg-accent-soft' : 'border-rule-strong bg-surface'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          aria-label="Trade file"
          accept=".xlsx,.csv"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) validateAndProcessFile(file);
          }}
          className="hidden"
        />
        <div className="min-w-0">
          <p className="text-xl font-semibold text-ink">Drop broker trade log or browse</p>
          <p className="mt-1 max-w-[62ch] text-sm text-muted">
            Supports MetaTrader 4 / MetaTrader 5 exports and custom journal spreadsheets. Use .xlsx or .csv, up to {limit}.
          </p>
        </div>
        <button
          ref={selectButtonRef}
          type="button"
          aria-disabled={isLoading}
          onClick={() => {
            if (!isLoading) fileInputRef.current?.click();
          }}
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-5 text-base font-semibold text-white transition-colors hover:bg-accent-hover active:translate-y-px aria-disabled:cursor-wait aria-disabled:opacity-60"
        >
          {isLoading ? 'Processing File…' : 'Select File'}
        </button>
      </div>
      {isLoading && <p role="status" className="sr-only">Preparing the import preview.</p>}
      {error && (
        <Notice tone="loss" role="alert">{error}</Notice>
      )}
    </section>
  );
};
