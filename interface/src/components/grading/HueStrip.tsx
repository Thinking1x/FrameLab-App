import { type KeyboardEvent, type PointerEvent } from 'react';
import { BAND_HUES } from '../../lib/grading/config';
import { useApp } from '../../state/app';
import { hueColor, HUE_TRACK } from './controls';
import { snapHue } from './hue-bands';

const stripGradient = HUE_TRACK.replace('90deg', 'to bottom');
const huePosition = (hue: number) => `${hue / 3.6}%`;

export function HueStrip({ hue, valueText, markers, onChange }: {
  hue: number; valueText: string; markers: number[]; onChange: (hue: number) => void;
}) {
  const { t } = useApp();

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = Math.min(rect.height, Math.max(0, e.clientY - rect.top));
    let closest: number | undefined;
    let distance = 6;
    for (const marker of markers) {
      const next = Math.abs(y - marker * rect.height / 360);
      if (next < distance) { closest = marker; distance = next; }
    }
    onChange(closest ?? snapHue(Math.min(359.5, y / rect.height * 360)));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 1;
    // 0° is drawn at the top, so the handle follows the arrow: Down raises the hue.
    const deltas: Record<string, number> = { ArrowDown: step, ArrowUp: -step, PageDown: 30, PageUp: -30 };
    const delta = deltas[e.key];
    if (delta === undefined && e.key !== 'Home') return;
    e.preventDefault();
    onChange(e.key === 'Home' ? 0 : snapHue(hue + delta));
  };

  return (
    <div role="slider" tabIndex={0} aria-label={t('cg.huePickerSelect')} aria-orientation="vertical"
      aria-valuemin={0} aria-valuemax={359.5} aria-valuenow={Math.min(hue, 359.5)} aria-valuetext={valueText}
      data-testid="hue-strip" style={{ background: stripGradient }}
      className="relative min-h-40 w-8 cursor-crosshair touch-none select-none rounded-md ring-1 ring-ink-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink-300 sm:min-h-52"
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus({ preventScroll: true });
        pick(e);
      }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e); }}
      onKeyDown={onKeyDown}>
      {BAND_HUES.map(band => <span key={band} aria-hidden="true" style={{ top: huePosition(band) }}
        className="pointer-events-none absolute -right-0.5 h-px w-1.5 bg-ink-100/50" />)}
      {markers.map(marker => <span key={marker} aria-hidden="true" data-testid={`hue-strip-marker-${marker}`} style={{ top: huePosition(marker) }}
        className="absolute -right-1 h-0.5 w-2 -translate-y-1/2 rounded-full bg-ink-100 shadow-[0_0_0_1px_#15171b]" />)}
      <span aria-hidden="true" data-testid="hue-strip-handle" style={{ top: huePosition(hue) }}
        className="pointer-events-none absolute inset-x-0 h-0.5 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_1px_#15171b]">
        <span className="absolute -right-1 top-1/2 size-2.5 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_#15171b]" style={{ background: hueColor(hue) }} />
      </span>
    </div>
  );
}
