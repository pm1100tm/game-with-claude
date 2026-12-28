import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { cx } from '../lib';

const TONES = {
  primary: 'bg-pencil text-white hover:bg-pencil-dark',
  plain: 'bg-paper text-ink ring-1 ring-inset ring-line hover:bg-table',
  ghost: 'text-ink hover:bg-ink/8',
  danger: 'bg-fix text-white hover:brightness-90',
};
export type ButtonTone = keyof typeof TONES;
export const buttonClass = (tone: ButtonTone = 'plain') =>
  cx('inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40', TONES[tone]);

export function Button({ tone, icon, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: ButtonTone; icon?: ReactNode }) {
  return <button type="button" className={cx(buttonClass(tone), className)} {...rest}>{icon}{children}</button>;
}

export function IconButton({ label, active, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={active}
      className={cx('grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg disabled:cursor-not-allowed disabled:opacity-30', active ? 'bg-ink text-white' : 'text-ink hover:bg-ink/8', className)} {...rest}>
      {children}
    </button>
  );
}

export function TextField({ label, hint, multiline, ...rest }: { label: string; hint?: string; multiline?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const className = 'w-full rounded-lg bg-paper px-3 py-2 text-sm ring-1 ring-inset ring-line placeholder:text-ink-soft/70';
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      {multiline ? <textarea id={id} rows={3} className={cx(className, 'resize-y')} {...(rest as object)} /> : <input id={id} className={className} {...rest} />}
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

export function Slider({ label, value, min, max, step = 1, unit = '', onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (value: number) => void }) {
  return (
    <label className="block text-sm">
      <span className="flex justify-between"><span>{label}</span><span className="tabular-nums text-ink-soft">{Math.round(value * 100) / 100}{unit}</span></span>
      <input type="range" className="mt-1 w-full accent-pencil" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

const SWATCHES = ['#1d2b3a', '#ffffff', '#8a5a3c', '#ffd9b8', '#ff8fa3', '#e5383b', '#ff9f1c', '#ffd84d', '#6bbf59', '#4cc3e0', '#3d6fe0', '#9b6ddf'];

export function ColorField({ label, value, onChange, allowNone }: { label: string; value: string | null; onChange: (value: string | null) => void; allowNone?: boolean }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm">{label}</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {allowNone && (
          <button type="button" aria-label={`${label} 없음`} aria-pressed={value === null} onClick={() => onChange(null)}
            className={cx('h-6 cursor-pointer rounded-full px-2 text-xs ring-1 ring-inset', value === null ? 'bg-ink text-white ring-ink' : 'ring-line hover:bg-table')}>없음</button>
        )}
        {SWATCHES.map((c) => (
          <button type="button" key={c} aria-label={`${label} ${c}`} aria-pressed={value === c} onClick={() => onChange(c)} style={{ background: c }}
            className={cx('size-6 cursor-pointer rounded-full ring-1 ring-inset ring-ink/20', value === c && 'outline-2 outline-offset-2 outline-pencil')} />
        ))}
        <input type="color" aria-label={`${label} 직접 고르기`} title="직접 고르기" value={value ?? '#ffffff'} onChange={(e) => onChange(e.target.value)}
          className={cx('h-6 w-9 cursor-pointer rounded', value && !SWATCHES.includes(value) && 'outline-2 outline-offset-2 outline-pencil')} />
      </div>
    </fieldset>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
      {label}
      <input type="checkbox" className="size-4 accent-pencil" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: ReactNode }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg bg-ink/8 p-0.5">
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cx('h-8 flex-1 cursor-pointer rounded-md px-2.5 text-sm font-medium whitespace-nowrap', o.value === value ? 'bg-paper text-ink' : 'text-ink-soft hover:text-ink')}>{o.label}</button>
      ))}
    </div>
  );
}
