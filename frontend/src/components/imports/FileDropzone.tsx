import React, { useRef, useState } from 'react';
import { UploadCloud, AlertCircle } from 'lucide-react';

interface FileDropzoneProps {
  onFileSelect: (file: File) => void;
  isLoading?: boolean;
  selectButtonRef?: React.Ref<HTMLButtonElement>;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  onFileSelect,
  isLoading = false,
  selectButtonRef,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateAndProcessFile = (file: File) => {
    if (isLoading) return;
    setError(null);
    const ext = file.name.match(/\.[^.]+$/)?.[0].toLowerCase();
    if (ext === '.xls') {
      setError(
        'Legacy binary .xls files are not supported (openpyxl only reads .xlsx). Please re-save your file as .xlsx or .csv.'
      );
      return;
    }
    if (!ext || !['.xlsx', '.csv'].includes(ext)) {
      setError('Unsupported file extension. Please select an .xlsx or .csv file.');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setError('File size exceeds the 15 MB limit.');
      return;
    }

    onFileSelect(file);
  };

  return (
    <section aria-labelledby="import-upload-heading" className="min-w-0 space-y-4 rounded-xl border border-[#1E2638] bg-[#0F1420] p-4 sm:p-6">
      <ol aria-label="Import steps" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400">
        <li aria-current="step" className="font-semibold text-blue-300">1. Upload</li>
        <li>2. Review</li>
        <li>3. Confirm</li>
      </ol>
      <h2 id="import-upload-heading" className="text-base font-semibold text-slate-100">Upload a trade file</h2>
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
        className={`flex flex-col items-center gap-4 rounded-xl border border-dashed px-4 py-7 text-center transition-colors sm:py-9 ${
          isDragOver ? 'border-blue-400 bg-blue-500/10' : 'border-slate-700 bg-[#0A0E17]'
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
        <div aria-hidden="true" className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-3 text-blue-300">
          <UploadCloud className="size-6" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-200">Drop broker trade log or browse</p>
          <p className="text-xs leading-relaxed text-slate-400">
            Supports MetaTrader 4 / MetaTrader 5 exports and custom journal spreadsheets (.xlsx, .csv). Max size 15 MB. Legacy binary .xls is not supported — re-save as .xlsx or .csv.
          </p>
        </div>
        <button
          ref={selectButtonRef}
          type="button"
          aria-disabled={isLoading}
          onClick={() => {
            if (!isLoading) fileInputRef.current?.click();
          }}
          className="min-h-10 rounded-lg border border-blue-500 bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 aria-disabled:cursor-wait aria-disabled:opacity-60"
        >
          {isLoading ? 'Processing File…' : 'Select File'}
        </button>
      </div>
      {isLoading && <p role="status" className="sr-only">Preparing the import preview.</p>}
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
};
