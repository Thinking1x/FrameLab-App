import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function Panel({ kicker, title, actions, children, className, bodyClass, testId }: {
  kicker?: ReactNode;
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  testId?: string;
}) {
  return (
    <section className={cx('panel overflow-hidden', className)} data-testid={testId}>
      {(kicker || title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700/70 bg-ink-850/45 px-5 py-3.5">
          <div className="min-w-0">
            {kicker && <div className="kicker mb-0.5">{kicker}</div>}
            {title && <h2 className="text-[15px] font-semibold tracking-tight text-ink-100">{title}</h2>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx('p-5', bodyClass)}>{children}</div>
    </section>
  );
}

type Tone = 'accent' | 'emerald' | 'amber' | 'red' | 'slate' | 'sky' | 'violet';
const TONES: Record<Tone, string> = {
  accent: 'border-accent-400/35 bg-accent-400/10 text-accent-300',
  emerald: 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300',
  amber: 'border-amber-400/35 bg-amber-400/10 text-amber-300',
  red: 'error-message border-red-400/35 bg-red-400/10 text-red-300',
  slate: 'border-ink-600/90 bg-ink-800 text-ink-300',
  sky: 'border-sky-400/35 bg-sky-400/10 text-sky-300',
  violet: 'border-violet-400/35 bg-violet-400/10 text-violet-300',
};

export function Badge({ tone = 'slate', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight', TONES[tone], className)}>
      {children}
    </span>
  );
}

export function Button({ variant = 'secondary', icon, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: ReactNode;
}) {
  return (
    <button type="button" className={cx(`btn-${variant}`, className)} {...rest}>
      {icon}
      {children}
    </button>
  );
}

export function Field({ label, hint, children, className, htmlFor }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function Select<T extends string | number>({ value, options, onChange, id, testId, disabled }: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  id?: string;
  testId?: string;
  disabled?: boolean;
}) {
  return (
    <select
      id={id}
      data-testid={testId}
      disabled={disabled}
      className="input appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%2396969f%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:14px] bg-[right_0.75rem_center] bg-no-repeat pr-8"
      value={String(value)}
      onChange={(e) => {
        const opt = options.find((o) => String(o.value) === e.target.value);
        if (opt) onChange(opt.value);
      }}
    >
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)}>
          {typeof o.label === 'string' || typeof o.label === 'number' ? o.label : String(o.value)}
        </option>
      ))}
    </select>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, testId, size = 'md' }: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  testId?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex flex-wrap gap-0.5 rounded-lg border border-ink-700/90 bg-ink-950/70 p-0.5" role="radiogroup" data-testid={testId}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'rounded-md font-medium transition motion-reduce:transition-none',
              size === 'sm' ? 'min-h-7 px-2.5 py-1 text-xs' : 'min-h-8 px-3 py-1 text-[13px]',
              active ? 'bg-ink-750 text-accent-300 shadow-[0_1px_0_0_rgba(255,255,255,0.06)_inset]' : 'text-ink-400 hover:bg-ink-850 hover:text-ink-100',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Slider({ label, value, min, max, step, onChange, format, testId }: {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  testId?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="label" htmlFor={id}>{label}</label>
        <span className="mono rounded bg-ink-850 px-1.5 py-0.5 text-xs text-accent-300">{format ? format(value) : value}</span>
      </div>
      <input
        type="range"
        id={id}
        data-testid={testId}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

export function Toggle({ checked, onChange, label, testId }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; testId?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-200">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        data-testid={testId}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition motion-reduce:transition-none', checked ? 'border-accent-400/50 bg-accent-400/30' : 'border-ink-600 bg-ink-850')}
      >
        <span className={cx('absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all motion-reduce:transition-none', checked ? 'left-[18px] bg-accent-300' : 'left-0.5 bg-ink-400')} />
      </button>
      <span className="leading-snug">{label}</span>
    </label>
  );
}

export function Progress({ value, indeterminate }: { value: number; indeterminate?: boolean }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-850 ring-1 ring-ink-700/70" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div
        className={cx('h-full rounded-full bg-gradient-to-r from-accent-500 to-accent-300 transition-[width] duration-300 motion-reduce:transition-none', indeterminate && 'animate-soft-pulse')}
        style={{ width: `${Math.max(2, Math.min(100, value * 100))}%` }}
      />
    </div>
  );
}

export function Stat({ label, value, sub, testId }: { label: ReactNode; value: ReactNode; sub?: ReactNode; testId?: string }) {
  return (
    <div className="rounded-xl border border-ink-700/75 bg-ink-850/80 px-3.5 py-2.5 shadow-[0_1px_0_0_rgba(255,255,255,0.03)_inset]" data-testid={testId}>
      <div className="kicker !text-[10px]">{label}</div>
      <div className="mono mt-1 truncate text-[15px] font-semibold text-ink-100">{value}</div>
      {sub && <div className="mt-0.5 truncate text-[11px] text-ink-400">{sub}</div>}
    </div>
  );
}

export function StatusIcon({ status, className }: { status: 'pass' | 'warn' | 'fail' | 'info'; className?: string }) {
  const c = cx('h-4 w-4 shrink-0', className);
  if (status === 'pass') return <CheckCircle2 className={cx(c, 'text-emerald-400')} />;
  if (status === 'warn') return <AlertTriangle className={cx(c, 'text-amber-400')} />;
  if (status === 'fail') return <XCircle className={cx(c, 'text-red-400')} />;
  return <Info className={cx(c, 'text-sky-400')} />;
}

export function Callout({ tone = 'amber', icon, children, testId }: { tone?: 'amber' | 'red' | 'sky' | 'accent' | 'emerald'; icon?: ReactNode; children: ReactNode; testId?: string }) {
  const tones = {
    amber: 'border-amber-400/30 bg-amber-400/[0.07] text-amber-100',
    red: 'error-message border-red-400/35 bg-red-400/[0.08] text-red-100',
    sky: 'border-sky-400/30 bg-sky-400/[0.07] text-sky-100',
    accent: 'border-accent-400/30 bg-accent-400/[0.07] text-accent-100',
    emerald: 'border-emerald-400/30 bg-emerald-400/[0.07] text-emerald-100',
  };
  return (
    <div className={cx('flex gap-3 rounded-xl border px-4 py-3 text-[13px] leading-relaxed', tones[tone])} data-testid={testId} role={tone === 'red' ? 'alert' : undefined}>
      {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function KV({ rows, testId }: { rows: [ReactNode, ReactNode][]; testId?: string }) {
  return (
    <dl className="grid grid-cols-[minmax(0,44%)_1fr] gap-x-4 gap-y-1.5 text-[13px]" data-testid={testId}>
      {rows.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="border-b border-ink-800/70 py-1 text-ink-400">{k}</dt>
          <dd className="mono min-w-0 border-b border-ink-800/70 py-1 break-words text-ink-100">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-ink-800/90 pb-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-ink-100 sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-ink-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
