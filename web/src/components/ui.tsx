import type { ReactNode } from 'react';

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight sm:text-[1.7rem]">{title}</h1>
        {description && <p className="muted mt-1 max-w-3xl text-sm">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** A segmented control: one choice out of a few, as radio buttons styled like a toggle. */
export function Segmented<T extends string>({ name, label, value, options, onChange }: {
  name: string;
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="flex items-center gap-2">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden="true" className="muted text-xs font-semibold tracking-wide uppercase">
        {label}
      </span>
      <div className="inline-flex rounded-card border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950">
        {options.map((o) => (
          <label
            key={o.value}
            className="cursor-pointer rounded-[10px] px-3 py-1.5 text-sm font-medium text-slate-700 has-checked:bg-primary has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-primary dark:text-slate-300 dark:has-checked:bg-indigo-500"
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
