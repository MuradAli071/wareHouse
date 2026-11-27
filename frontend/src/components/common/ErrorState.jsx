import { AlertCircle, RefreshCw } from 'lucide-react';

export default function ErrorState({ message, onRetry }) {
  return (
    <div
      aria-live="polite"
      className="flex flex-col items-center px-5 py-10 text-center"
      role="alert"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-700">
        <AlertCircle aria-hidden="true" className="h-5 w-5" />
      </span>
      <p className="mt-3 max-w-lg text-sm text-slate-700">{message}</p>
      {onRetry && (
        <button
          className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
          onClick={onRetry}
          type="button"
        >
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Try again
        </button>
      )}
    </div>
  );
}
