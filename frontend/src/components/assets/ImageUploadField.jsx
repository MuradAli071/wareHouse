import { ImagePlus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

const maximumImageSize = 5 * 1024 * 1024;
const allowedTypes = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
]);

function getFileExtension(filename) {
  const lastDot = filename.lastIndexOf('.');
  return lastDot >= 0 ? filename.slice(lastDot).toLowerCase() : '';
}

function validateImage(file) {
  const expectedType = allowedTypes.get(getFileExtension(file.name));
  if (!expectedType || expectedType !== file.type.toLowerCase()) {
    return 'Choose a JPG, JPEG, PNG, or WEBP image with a matching file type.';
  }
  if (file.size > maximumImageSize) {
    return 'The photograph must be 5 MB or smaller.';
  }
  return '';
}

export default function ImageUploadField({
  file,
  onChange,
  error,
  disabled = false,
  required = true,
  currentImageUrl = null,
}) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const inputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  useEffect(() => {
    if (!file && inputRef.current) {
      inputRef.current.value = '';
    }
  }, [file]);

  function handleFileChange(event) {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) {
      return;
    }

    const validationError = validateImage(selectedFile);
    if (validationError) {
      onChange(file, validationError);
      event.target.value = '';
      return;
    }
    onChange(selectedFile, '');
  }

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor={inputId}>
        Photograph
        {required ? (
          <span aria-hidden="true" className="ml-1 text-rose-600">*</span>
        ) : (
          <span className="ml-1 text-xs font-normal text-slate-500">(optional)</span>
        )}
      </label>
      <input
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        aria-describedby={`${inputId}-hint${error ? ` ${errorId}` : ''}`}
        aria-invalid={Boolean(error)}
        aria-required={required}
        className="sr-only"
        disabled={disabled}
        id={inputId}
        onChange={handleFileChange}
        ref={inputRef}
        required={required}
        tabIndex={-1}
        type="file"
      />

      {file ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {previewUrl ? (
              <img
                alt={`Preview of selected asset photograph, ${file.name}`}
                className="h-44 w-full rounded-lg bg-slate-100 object-contain sm:h-32 sm:w-44"
                src={previewUrl}
              />
            ) : currentImageUrl ? (
              <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
                <img
                  alt="Current asset photograph"
                  className="h-44 w-full rounded-lg bg-slate-100 object-contain sm:h-32 sm:w-44"
                  crossOrigin="use-credentials"
                  src={currentImageUrl}
                />
                <div>
                  <p className="text-sm font-medium text-slate-900">Current photograph</p>
                  <button
                    className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={disabled}
                    onClick={() => inputRef.current?.click()}
                    type="button"
                  >
                    <RefreshCw aria-hidden="true" className="h-4 w-4" />
                    Replace
                  </button>
                </div>
              </div>
            ) : (
              <div
                aria-label="Preparing photograph preview"
                className="h-44 w-full animate-pulse rounded-lg bg-slate-100 sm:h-32 sm:w-44"
                role="img"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="break-all text-sm font-medium text-slate-900">{file.name}</p>
              <p className="mt-1 text-xs text-slate-500">
                {(file.size / (1024 * 1024)).toFixed(2)} MB
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={disabled}
                  onClick={() => inputRef.current?.click()}
                  type="button"
                >
                  <RefreshCw aria-hidden="true" className="h-4 w-4" />
                  Replace
                </button>
                <button
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-rose-700 hover:bg-rose-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => onChange(null, '')}
                  disabled={disabled}
                  type="button"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                  Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed bg-white px-5 py-7 text-center hover:bg-slate-50 ${
            error ? 'border-rose-400' : 'border-slate-300'
          }`}
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-700">
            <ImagePlus aria-hidden="true" className="h-5 w-5" />
          </span>
          <button
            className="mt-3 inline-flex min-h-10 items-center rounded-md px-2 text-sm font-semibold text-blue-700 hover:text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            type="button"
          >
            <Upload aria-hidden="true" className="mr-1 h-4 w-4" />
            Choose a photograph
          </button>
          <span className="mt-1 text-xs text-slate-500">JPG, JPEG, PNG or WEBP · up to 5 MB</span>
        </div>
      )}

      <p className="mt-2 text-xs text-slate-500" id={`${inputId}-hint`}>
        {required
          ? 'Select a clear photograph of the asset. A local preview is shown before any upload.'
          : 'Leave this unchanged to keep the current photograph, or choose a replacement.'}
      </p>
      {error && (
        <p className="mt-1.5 text-sm text-rose-700" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}
