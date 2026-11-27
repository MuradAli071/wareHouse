import { Boxes } from 'lucide-react';

export default function EmptyState({
  title,
  description,
  action,
  icon: Icon = Boxes,
  compact = false,
}) {
  return (
    <div className={`flex flex-col items-center text-center ${compact ? 'py-8' : 'px-5 py-14'}`}>
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <Icon aria-hidden="true" className="h-6 w-6" />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
