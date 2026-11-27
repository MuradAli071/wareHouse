export default function LoadingState({ label = 'Loading assets' }) {
  return (
    <div
      aria-label={label}
      aria-live="polite"
      className="flex items-center justify-center gap-3 px-5 py-12 text-sm text-slate-600"
      role="status"
    >
      <span
        aria-hidden="true"
        className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-blue-700"
      />
      {label}…
    </div>
  );
}
