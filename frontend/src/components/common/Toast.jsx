import { CheckCircle2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const defaultDuration = 3500;

export default function Toast({ message, onDismiss, duration = defaultDuration }) {
  const [visible, setVisible] = useState(Boolean(message));
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    setVisible(Boolean(message));
    if (!message) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setVisible(false);
      onDismissRef.current?.();
    }, duration);

    return () => window.clearTimeout(timer);
  }, [duration, message]);

  if (!message || !visible) {
    return null;
  }

  function dismiss() {
    setVisible(false);
    onDismissRef.current?.();
  }

  return (
    <div
      aria-live="polite"
      className="fixed right-4 top-4 z-[100] flex max-w-sm items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 shadow-lg"
      role="status"
    >
      <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
      <span className="flex-1">{message}</span>
      <button
        aria-label="Dismiss notification"
        className="rounded p-0.5 text-emerald-800 hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
        onClick={dismiss}
        type="button"
      >
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
