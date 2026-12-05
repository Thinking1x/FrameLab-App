/**
 * Colour wheel: a 2-D puck for the chroma offset and a master (luminance)
 * slider. The puck's x is +Cb (towards blue) and y is +Cr (towards red), the
 * same axes as the vectorscope, so the wheel's colours show the direction a
 * move pushes the image. Values are in the unit disk; the pipeline scales
 * them per wheel (WHEEL_SCALE in pipeline.ts).
 *
 * Pointer: drag anywhere on the wheel (relative, Shift = fine). Keyboard on
 * the wheel: arrows move 0.01 (Shift 0.1, Alt 0.002); Backspace resets.
 */
import { useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { RANGES, type Wheel } from '../../lib/grading/config';
import { chromaToRgb } from '../../lib/grading/pipeline';
import { useApp } from '../../state/app';
import { GradeSlider, IconButton, NumberInput } from './controls';

const SIZE = 120;

function wheelImage(size: number): string {
  const c = document.createElement('canvas');
  c.width = c.height = size * 2;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(c.width, c.height);
  const R = c.width / 2;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const dx = (x + 0.5 - R) / R, dy = (R - y - 0.5) / R;
      const r = Math.hypot(dx, dy);
      const i = (y * c.width + x) * 4;
      if (r > 1) { img.data[i + 3] = 0; continue; }
      const d = chromaToRgb(dx * 0.32, dy * 0.32);
      const base = 0.36;
      img.data[i] = 255 * Math.min(1, Math.max(0, base + d[0] * 0.9));
      img.data[i + 1] = 255 * Math.min(1, Math.max(0, base + d[1] * 0.9));
      img.data[i + 2] = 255 * Math.min(1, Math.max(0, base + d[2] * 0.9));
      img.data[i + 3] = r > 0.985 ? Math.round(255 * (1 - r) / 0.015) : 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

let cachedImage = '';

const limit = (x: number, y: number) => {
  const r = Math.hypot(x, y);
  return r > 1 ? [x / r, y / r] : [x, y];
};
const round = (v: number) => Math.round(v * 1000) / 1000;

export function ColorWheel({ id, label, value, onChange, disabled }: {
  id: string; label: string; value: Wheel; onChange: (w: Wheel) => void; disabled?: boolean;
}) {
  const { t } = useApp();
  const image = useMemo(() => (cachedImage ||= wheelImage(SIZE)), []);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const surface = useRef<HTMLDivElement>(null);
  const latest = useRef(value);
  useEffect(() => { latest.current = value; }, [value]);

  const set = (x: number, y: number, lum = latest.current.lum) => {
    const [lx, ly] = limit(x, y);
    const next = { x: round(lx), y: round(ly), lum };
    latest.current = next;
    onChange(next);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    drag.current = { px: e.clientX, py: e.clientY, x: latest.current.x, y: latest.current.y };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const R = (surface.current?.clientWidth ?? SIZE) / 2;
    const k = e.shiftKey ? 0.2 : 1;
    set(d.x + ((e.clientX - d.px) / R) * k, d.y - ((e.clientY - d.py) / R) * k);
  };
  const onPointerUp = () => { drag.current = null; };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const step = e.shiftKey ? 0.1 : e.altKey ? 0.002 : 0.01;
    const v = latest.current;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[e.key]) {
      e.preventDefault();
      set(v.x + moves[e.key][0], v.y + moves[e.key][1]);
    } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Home') {
      e.preventDefault();
      set(0, 0);
    }
  };

  const angle = (Math.atan2(value.y, value.x) * 180) / Math.PI;
  const amount = Math.hypot(value.x, value.y);
  const changed = amount > 0 || value.lum !== 0;
  const valueText = t('cg.wheelValue', { amount: Math.round(amount * 100), angle: Math.round((angle + 360) % 360), lum: value.lum.toFixed(2) });

  return (
    <div className="grade-readouts grid w-full max-w-[10rem] min-w-0 justify-items-center gap-1.5" data-testid={`wheel-${id}`} data-changed={changed || undefined}>
      <div className="flex w-full items-center justify-between gap-1.5 border-b border-ink-800 pb-1">
        <span className="label">{label}</span>
        <IconButton label={t('cg.resetWheel', { wheel: label })} onClick={() => onChange({ x: 0, y: 0, lum: 0 })} disabled={!changed || disabled}
          className="size-7! border border-ink-700 bg-ink-850" testId={`wheel-${id}-reset`}>
          <RotateCcw className="size-3.5" />
        </IconButton>
      </div>
      <div
        ref={surface}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={t('cg.wheelPuck', { wheel: label })}
        aria-valuetext={valueText}
        aria-valuenow={Math.round(amount * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-disabled={disabled || undefined}
        data-testid={`wheel-${id}-pad`}
        className="relative aspect-square w-full max-w-[min(22dvh,8rem)] cursor-crosshair touch-none select-none rounded-full outline-offset-2"
        style={{ backgroundImage: `url(${image})`, backgroundSize: 'cover' }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onDoubleClick={() => !disabled && set(0, 0)}
        onKeyDown={onKeyDown}
      >
        <svg viewBox="-1 -1 2 2" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
          <circle r="0.5" fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="0.01" />
          <line x1="-1" x2="1" y1="0" y2="0" stroke="rgba(0,0,0,0.25)" strokeWidth="0.01" />
          <line y1="-1" y2="1" x1="0" x2="0" stroke="rgba(0,0,0,0.25)" strokeWidth="0.01" />
          {amount > 0 && <line x1="0" y1="0" x2={value.x} y2={-value.y} stroke="rgba(255,255,255,0.7)" strokeWidth="0.015" />}
          <circle cx={value.x} cy={-value.y} r="0.075" fill="rgba(20,20,20,0.35)" stroke="white" strokeWidth="0.025" />
        </svg>
      </div>
      <div className="label flex w-full items-center justify-between gap-1">
        <span>Cb</span>
        <NumberInput value={value.x} range={RANGES.wheel.x} label={t('cg.wheelX', { wheel: label })} disabled={disabled}
          onChange={(x) => set(x, value.y)} testId={`wheel-${id}-x`} className="w-12! min-w-0" />
        <span>Cr</span>
        <NumberInput value={value.y} range={RANGES.wheel.y} label={t('cg.wheelY', { wheel: label })} disabled={disabled}
          onChange={(y) => set(value.x, y)} testId={`wheel-${id}-y`} className="w-12! min-w-0" />
      </div>
      <div className="w-full">
        <GradeSlider label={t('cg.wheelLumOf', { wheel: label })} value={value.lum} range={RANGES.wheel.lum} disabled={disabled}
          onChange={(lum) => { latest.current = { ...latest.current, lum }; onChange({ ...latest.current }); }} testId={`wheel-${id}-lum`} />
      </div>
    </div>
  );
}
