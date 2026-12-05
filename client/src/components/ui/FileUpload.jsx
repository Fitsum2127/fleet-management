import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Upload, X, FileText } from 'lucide-react';

export default function FileUpload({ value, onChange, accept = 'image/*,.pdf', multiple = false, maxFiles = 5, existing, maxMb = 5, capture, onReject }) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const [previews, setPreviews] = useState([]);
  const files = multiple ? (Array.isArray(value) ? value : []) : value ? [value] : [];

  useEffect(() => {
    const list = multiple ? (Array.isArray(value) ? value : []) : value ? [value] : [];
    const urls = list.map((f) => ((f.type || '').startsWith('image/') ? URL.createObjectURL(f) : null));
    setPreviews(urls);
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u));
  }, [value, multiple]);

  const pick = (fileList) => {
    const arr = Array.from(fileList || []);
    if (!arr.length) return;
    if (arr.some((f) => f.size > maxMb * 1024 * 1024)) {
      if (onReject) onReject(t('errors.fileTooLarge'));
      return;
    }
    onChange(multiple ? [...files, ...arr].slice(0, maxFiles) : arr[0]);
    if (inputRef.current) inputRef.current.value = '';
  };

  const removeAt = (index) => {
    if (multiple) onChange(files.filter((_, i) => i !== index));
    else onChange(null);
  };

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files);
        }}
        className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 p-4 text-center text-sm text-slate-500 hover:border-blue-400 hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-700/40"
      >
        <Upload className="h-5 w-5" />
        <span className="font-medium text-slate-700 dark:text-slate-200">{t('common.chooseFile')}</span>
        <span className="text-xs">{t('common.dragDrop')}</span>
      </div>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        multiple={multiple}
        capture={capture}
        onChange={(e) => pick(e.target.files)}
      />

      {files.length > 0 && (
        <ul className="mt-2 space-y-2">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-3 rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-700">
              {previews[i] ? (
                <img src={previews[i]} alt="" className="h-10 w-10 rounded object-cover" />
              ) : (
                <FileText className="h-6 w-6 text-slate-400" />
              )}
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <button type="button" onClick={() => removeAt(i)} className="rounded p-1 text-slate-400 hover:text-red-600" title={t('common.remove')}>
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {files.length === 0 && existing && (
        <p className="mt-2 text-xs text-slate-500">
          {t('common.currentFile')}:{' '}
          <a href={existing} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline dark:text-blue-400">
            {String(existing).split('/').pop()}
          </a>
        </p>
      )}
    </div>
  );
}