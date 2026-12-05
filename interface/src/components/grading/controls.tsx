/** Compact controls for the grading inspector. */
import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown, Eye, EyeOff, RotateCcw } from 'lucide-react';
import type { Range } from '../../lib/grading/config';
import { useApp } from '../../state/app';
import { cx } from '../ui';

const decimals = (step: number) => (step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3);

export function formatValue(v: number, range: Range): string {
  const d = decimals(range.step);
  const signed = range.min < 0 && range.unit !== 'deg';
  const n = `${signed && v > 0 ? '+' : ''}${v.toFixed(d)}`;
  switch (range.unit) {
    case 'stops': return `${n} st`;
    case 'mired': return `${n} M`;
    case 'deg': return `${v.toFixed(0)}°`;
    case 'px': return `${v.toFixed(d)} px`;
    case 'x': return `${v.toFixed(2)}×`;
    case 'nits': return `${v.toFixed(0)} nits`;
    case '%': return `${Math.round(v * 100)}%`;
    default: return n;
  }
}

const clampTo = (v: number, r: Range) => Math.min(r.max, Math.max(r.min, v));
const snap = (v: number, step: number) => Math.round(v / step) * step;

/** Numeric entry that commits on Enter or blur (Escape restores). */
export function NumberInput({ value, range, onChange, label, disabled, testId, className, format }: {
  value: number; range: Range; onChange: (v: number) => void; label: string; disabled?: boolean; testId?: string; className?: string; format?: (v: number) => string;
}) {
  const [text, setText] = useState(value.toFixed(decimals(range.step)));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setText(value.toFixed(decimals(range.step))); }, [value, editing, range.step]);
  const commitText = () => {
    setEditing(false);
    if (format && text === value.toFixed(decimals(range.step))) return;
    const n = Number(text.replace(',', '.'));
    if (Number.isFinite(n)) onChange(clampTo(snap(n, range.step / 10), range));
    else setText(value.toFixed(decimals(range.step)));
  };
  return (
    <input
      type="text" inputMode="decimal" aria-label={label} disabled={disabled} data-testid={testId} value={!editing && format ? format(value) : text}
      className={cx('mono min-h-6 w-16 rounded border border-ink-700 bg-ink-950 px-1.5 py-0.5 text-right text-xs text-accent-300 hover:border-ink-600 focus:border-accent-400', className)}
      onFocus={(e) => { setEditing(true); e.currentTarget.select(); }}
      onChange={(e) => setText(e.target.value)}
      onBlur={commitText}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.currentTarget.blur(); }
        else if (e.key === 'Escape') { setText(value.toFixed(decimals(range.step))); setEditing(false); e.currentTarget.blur(); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const step = range.step * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
          onChange(clampTo(snap(value + (e.key === 'ArrowUp' ? step : -step), step), range));
        }
      }}
    />
  );
}

/**
 * Slider with a numeric field. Double-click the slider or press Backspace
 * on it to reset; Shift+arrow on the numeric field moves 10 steps, Alt+arrow
 * a tenth of a step.
 */
export function GradeSlider({ label, value, range, onChange, testId, disabled, track, hint, swatch, format, onDrag }: {
  label: string; value: number; range: Range; onChange: (v: number) => void; testId?: string; disabled?: boolean;
  onDrag?: (active: boolean) => void;
  /** CSS background for a gradient strip under the slider (hue controls). */
  track?: string;
  swatch?: string;
  format?: (v: number) => string;
  hint?: ReactNode;
}) {
  const id = useId();
  const { t } = useApp();
  const changed = Math.abs(value - range.neutral) > range.step / 20;
  const percent = (point: number) => `${100 * (point - range.min) / (range.max - range.min)}%`;
  return (
    <div className="group grid gap-0.5" data-changed={changed || undefined}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={cx('min-w-0 text-xs font-medium', changed ? 'text-ink-100' : 'text-ink-300')}
          onDoubleClick={() => !disabled && onChange(range.neutral)} title={t('cg.resetHint')}>
          {changed && <span className="mr-1 inline-block size-1.5 rounded-full bg-accent-400 align-middle" aria-hidden="true" />}
          {swatch && <span className="mr-1 inline-block size-2.5 rounded-full" style={{ background: swatch }} aria-hidden="true" />}
          {label}
        </label>
        <NumberInput value={value} range={range} format={format} onChange={onChange} label={label} disabled={disabled} testId={testId ? `${testId}-value` : undefined} />
      </div>
      <div className="relative h-6">
      <span className="pointer-events-none absolute inset-x-2 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ink-600" aria-hidden="true"
        style={{ background: track } as CSSProperties}>
        <span className="absolute -top-0.5 h-2.5 w-px bg-ink-100" style={{ left: percent(range.neutral) }} />
      </span>
      <input
        id={id} type="range" min={range.min} max={range.max} step={range.step} value={value} disabled={disabled}
        data-testid={testId} aria-valuetext={format ? format(value) : formatValue(value, range)}
        className="grade-range relative h-6 w-full"
        title={t('cg.resetHint')}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerDown={onDrag && ((e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          onDrag(true);
        })}
        onLostPointerCapture={onDrag && (() => onDrag(false))}
        onDoubleClick={() => onChange(range.neutral)}
        onKeyDown={(e) => { if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); onChange(range.neutral); } }}
      />
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

/** OKLCh hue gradient (the hue axis the qualifier and hue curves use). */
export const HUE_TRACK = `linear-gradient(90deg in oklch longer hue, oklch(0.72 0.14 0), oklch(0.72 0.14 359.9))`;
export const hueColor = (h: number, L = 0.72, C = 0.14) => `oklch(${L} ${C} ${h})`;

export function Section({ title, children, defaultOpen = true, actions, testId, changed, onReset }: {
  title: string; children: ReactNode; onReset?: () => void; defaultOpen?: boolean; actions?: ReactNode; testId?: string; changed?: boolean;
}) {
  const { t } = useApp();
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className="border-b border-ink-800/90 last:border-b-0" data-testid={testId}>
      <div className="flex items-center gap-1 px-3 py-1.5">
        <button type="button" className="flex min-h-8 flex-1 items-center gap-1.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-300 hover:text-ink-100"
          aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <ChevronDown className={cx('size-3.5 transition-transform motion-reduce:transition-none', !open && '-rotate-90')} aria-hidden="true" />
          {title}
          {changed && <span className="size-1.5 rounded-full bg-accent-400" aria-hidden="true" />}
        </button>
        {actions}
        {onReset && <IconButton label={t('cg.resetSection', { section: title })} onClick={onReset} disabled={!changed}
          testId={`${testId ?? 'section'}-reset`} className="size-7"><RotateCcw className="size-3.5" /></IconButton>}
      </div>
      {open && <div id={id} className="grid gap-3 px-3 pb-3">{children}</div>}
    </section>
  );
}

export function IconButton({ label, onClick, children, active, disabled, testId, className, pressed }: {
  label: string; onClick: () => void; children: ReactNode; active?: boolean; disabled?: boolean; testId?: string; className?: string; pressed?: boolean;
}) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} data-testid={testId} aria-pressed={pressed}
      className={cx('inline-flex size-8 shrink-0 items-center justify-center rounded-md transition disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none',
        active ? 'bg-accent-400/15 text-accent-300' : 'text-ink-300 hover:bg-ink-750 hover:text-ink-100', className)}>
      {children}
    </button>
  );
}

export function Switch({ checked, onChange, label, testId, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; testId?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} title={label} data-testid={testId} disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx('relative h-6 w-9 shrink-0 rounded-full border transition disabled:opacity-40 motion-reduce:transition-none', checked ? 'border-accent-400/50 bg-accent-400/30' : 'border-ink-600 bg-ink-800')}>
      <span className={cx('absolute top-1 size-3.5 rounded-full transition-all motion-reduce:transition-none', checked ? 'left-[18px] bg-accent-300' : 'left-0.5 bg-ink-400')} />
    </button>
  );
}

export function CheckRow({ checked, onChange, label, testId, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; testId?: string; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-200">
      <input type="checkbox" className="size-3.5 accent-accent-600" checked={checked} disabled={disabled} data-testid={testId}
        onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** Stage header: enable (affects export), viewer bypass (preview only) and reset. */
export function StageHeader({ title, enabled, onEnabled, bypassed, onBypass, onReset, changed, testId, children }: {
  title: string; enabled: boolean; onEnabled: (v: boolean) => void; bypassed: boolean; onBypass: (v: boolean) => void;
  onReset: () => void; changed: boolean; testId: string; children?: ReactNode;
}) {
  const { t } = useApp();
  return (
    <div className="sticky top-0 z-10 flex items-center gap-2.5 border-b border-ink-800 bg-ink-900/95 px-3 py-2.5 backdrop-blur" data-testid={testId}>
      <Switch checked={enabled} onChange={onEnabled} label={t('cg.stageEnabled', { stage: title })} testId={`${testId}-enabled`} />
      <h2 className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight text-ink-100">{title}</h2>
      {children}
      <IconButton label={t(bypassed ? 'cg.bypassOff' : 'cg.bypassOn', { stage: title })} pressed={bypassed} active={bypassed}
        onClick={() => onBypass(!bypassed)} testId={`${testId}-bypass`}
        className={bypassed ? '!bg-amber-400/18 !text-amber-300 ring-1 ring-inset ring-amber-400/35' : undefined}>
        {bypassed ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </IconButton>
      <IconButton label={t('cg.resetStage', { stage: title })} onClick={onReset} disabled={!changed} testId={`${testId}-reset`}>
        <RotateCcw className="size-4" />
      </IconButton>
    </div>
  );
}

/** Small segmented control for dense panels. */
export function Choice<T extends string>({ value, options, onChange, label, testId }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; testId?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} data-testid={testId} className="inline-flex flex-wrap gap-0.5 rounded-md border border-ink-700/90 bg-ink-950/70 p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
          data-testid={testId ? `${testId}-${o.value}` : undefined}
          className={cx('min-h-6 rounded px-2 py-1 text-xs font-medium transition motion-reduce:transition-none', o.value === value ? 'bg-ink-750 text-accent-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]' : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SelectRow<T extends string>({ label, value, options, onChange, testId, disabled }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; testId?: string; disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-2">
      <label htmlFor={id} className="truncate text-[11px] font-medium text-ink-300">{label}</label>
      <select id={id} value={value} disabled={disabled} data-testid={testId}
        className="min-h-7 rounded-md border border-ink-700 bg-ink-950 px-2 py-1 text-xs text-ink-100 hover:border-ink-600 focus:border-accent-400"
        onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
