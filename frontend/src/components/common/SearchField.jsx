import { Search, X } from 'lucide-react';
import { useId } from 'react';

export default function SearchField({ value, onChange, onClear }) {
  const inputId = useId();

  return (
    <div className="w-full sm:max-w-md">
      <label className="sr-only" htmlFor={inputId}>
        Search by Asset ID
      </label>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        />
        <input
          autoComplete="off"
          className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-10 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
          id={inputId}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Search by Asset ID"
          type="search"
          value={value}
        />
        {value && (
          <button
            aria-label="Clear search"
            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
            onClick={onClear}
            type="button"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
