import { AlertTriangle, Trash2 } from 'lucide-react';
import { useEffect, useRef } from 'react';

export default function DeleteAssetDialog({
  asset,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}) {
  const cancelButtonRef = useRef(null);
  const onCancelRef = useRef(onCancel);
  const titleId = 'delete-asset-title';
  const descriptionId = 'delete-asset-description';
  const errorId = 'delete-asset-error';

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!asset) {
      return undefined;
    }

    cancelButtonRef.current?.focus();
    return undefined;
  }, [asset]);

  useEffect(() => {
    if (!asset) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isDeleting) {
        onCancelRef.current();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [asset, isDeleting]);

  if (!asset) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <section
        aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
        aria-labelledby={titleId}
        aria-modal="true"
        className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl sm:p-6"
        role="dialog"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-700">
            <AlertTriangle aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-950" id={titleId}>
              Delete asset {asset.asset_id}?
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600" id={descriptionId}>
              This permanently deletes the asset record and its associated photograph. This action cannot be undone.
            </p>
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" id={errorId} role="alert">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isDeleting}
            onClick={onCancel}
            ref={cancelButtonRef}
            type="button"
          >
            Cancel
          </button>
          <button
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isDeleting}
            onClick={onConfirm}
            type="button"
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" />
            {isDeleting ? 'Deleting…' : 'Delete asset'}
          </button>
        </div>
      </section>
    </div>
  );
}
