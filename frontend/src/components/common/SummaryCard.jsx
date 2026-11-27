import { Info } from 'lucide-react';

export default function SummaryCard({ label, description, icon: Icon, value = '—' }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
        <Info aria-hidden="true" className="h-4 w-4 text-slate-300" />
      </div>
      <p className="mt-5 text-sm font-medium text-slate-600">{label}</p>
      <p
        aria-label={value === '—' ? `${label} not available yet` : `${label}: ${value}`}
        className="mt-2 text-3xl font-semibold tracking-tight text-slate-900"
      >
        {value}
      </p>
      <p className="mt-2 text-xs text-slate-500">{description}</p>
    </article>
  );
}
