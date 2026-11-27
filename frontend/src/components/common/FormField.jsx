import { useId } from 'react';

export default function FormField({
  label,
  name,
  value,
  onChange,
  onBlur,
  placeholder,
  error,
  disabled = false,
  required = false,
  autoComplete = 'off',
}) {
  const inputId = useId();
  const errorId = `${inputId}-error`;

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor={inputId}>
        {label}
        {required && (
          <span aria-hidden="true" className="ml-1 text-rose-600">
            *
          </span>
        )}
      </label>
      <input
        aria-describedby={error ? errorId : undefined}
        aria-invalid={Boolean(error)}
        autoComplete={autoComplete}
        className={`h-11 w-full rounded-lg border bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-2 ${
          error
            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
            : 'border-slate-300 focus:border-blue-600 focus:ring-blue-100'
        }`}
        id={inputId}
        disabled={disabled}
        name={name}
        onBlur={onBlur}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        type="text"
        value={value}
      />
      {error && (
        <p className="mt-1.5 text-sm text-rose-700" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}
