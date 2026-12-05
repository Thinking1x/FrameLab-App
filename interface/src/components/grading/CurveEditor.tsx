/**
 * Curve editor for the tone curves (x, y in 0–1), the hue curves (x = OKLCh
 * hue 0–360°, periodic; y = −1…1) and the axis curves (x in 0–1, y = −1…1).
 * The drawn line is evaluated with the same interpolation the pipeline uses
 * (monotone Steffen spline or linear), so there is no overshoot.
 *
 * Pointer: click empty space to add a point, drag to move, double-click a
 * point to delete. On an empty hue or axis curve the first point is added
 * with zero-valued neighbours so it affects only nearby values.
 * Keyboard (graph focused): arrows move the selected point (Shift ×10,
 * Alt fine), [ and ] select the previous/next point, Insert or + adds a
 * point after the selected one, Delete removes it.
 */
import { useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { BANDS, BAND_HUES, MAX_CURVE_POINTS, type Curve, type Range } from '../../lib/grading/config';
import type { CurvePoint } from '../../lib/grading/curves';
import { useApp } from '../../state/app';
import { cx } from '../ui';
import { bandValues, canSetHuePoint, changeBand, curveFunction, hueSliderScale, nearestBand, type CurveKind } from './hue-bands';
import { Choice, GradeSlider, hueColor, IconButton, NumberInput, Switch } from './controls';

type HueMode = 'sliders' | 'curve';
const modes = new Map<string, HueMode>();
const modeListeners = new Set<() => void>();
function subscribeMode(listener: () => void) {
  modeListeners.add(listener);
  return () => { modeListeners.delete(listener); };
}

const W = 256, H = 256;

function domain(kind: CurveKind) {
  return {
    x0: 0, x1: kind === 'hue' ? 360 : 1,
    y0: kind === 'tone' ? 0 : -1, y1: 1,
  };
}

const xRange = (kind: CurveKind): Range => (kind === 'hue' ? { min: 0, max: 359.5, step: 0.5, neutral: 0, unit: 'deg' } : { min: 0, max: 1, step: 0.001, neutral: 0 });
const yRange = (kind: CurveKind): Range => (kind === 'tone' ? { min: 0, max: 1, step: 0.001, neutral: 0 } : { min: -1, max: 1, step: 0.001, neutral: 0 });

const neutralPoints = (kind: CurveKind): CurvePoint[] => (kind === 'tone' ? [{ x: 0, y: 0 }, { x: 1, y: 1 }] : []);

export function CurveEditor({ id, kind, curve, onChange, label, color = '#e8eaef', histogram, background, xLabel, yLabel }: {
  id: string;
  kind: CurveKind;
  curve: Curve;
  onChange: (c: Curve, key: string | null) => void;
  label: string;
  color?: string;
  /** 256-bin histogram drawn behind a tone curve. */
  histogram?: Uint32Array | null;
  /** CSS background of the plot (hue gradients). */
  background?: string;
  xLabel?: string;
  yLabel?: string;
}) {
  const { t } = useApp();
  const svg = useRef<SVGSVGElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const drag = useRef<number | null>(null);
  const mode = useSyncExternalStore(subscribeMode, () => modes.get(id) ?? 'sliders');
  const sliders = kind === 'hue' && mode === 'sliders';
  const [hoverHue, setHoverHue] = useState<number | null>(null);
  const d = domain(kind);
  const pts = curve.points;
  const sel = selected !== null && selected < pts.length ? selected : null;

  const toPx = (p: CurvePoint) => ({ x: ((p.x - d.x0) / (d.x1 - d.x0)) * W, y: (1 - (p.y - d.y0) / (d.y1 - d.y0)) * H });
  const fromEvent = (e: { clientX: number; clientY: number }): CurvePoint => {
    const r = svg.current!.getBoundingClientRect();
    const fx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const fy = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    return { x: d.x0 + fx * (d.x1 - d.x0), y: d.y0 + (1 - fy) * (d.y1 - d.y0) };
  };
  const tidy = (p: CurvePoint): CurvePoint => ({
    x: kind === 'hue' ? Math.round(p.x * 2) / 2 : Math.round(p.x * 1000) / 1000,
    y: Math.round(p.y * 1000) / 1000,
  });

  const path = useMemo(() => {
    const fn = curveFunction(kind, curve);
    const parts: string[] = [];
    for (let i = 0; i <= 128; i++) {
      const x = d.x0 + ((d.x1 - d.x0) * i) / 128;
      const y = Math.min(d.y1, Math.max(d.y0, fn(x)));
      const p = toPx({ x, y });
      parts.push(`${i ? 'L' : 'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`);
    }
    return parts.join('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curve, kind]);

  const histPath = useMemo(() => {
    if (!histogram) return null;
    let max = 0;
    for (let i = 1; i < 255; i++) max = Math.max(max, histogram[i]);
    if (!max) return null;
    const norm = Math.log1p(max);
    const parts = [`M0,${H}`];
    for (let i = 0; i < 256; i++) parts.push(`L${((i + 0.5) / 256) * W},${H - (Math.log1p(histogram[i]) / norm) * H * 0.9}`);
    parts.push(`L${W},${H}Z`);
    return parts.join('');
  }, [histogram]);

  const emit = (points: CurvePoint[], key: string | null) => onChange({ ...curve, points }, key);
  const gestureKey = `curve.${id}`;

  const insert = (p: CurvePoint): number | null => {
    if (pts.length >= MAX_CURVE_POINTS) return null;
    const q = tidy(p);
    if (pts.some((o) => Math.abs(o.x - q.x) < (kind === 'hue' ? 2 : 0.01))) return null;
    let next = [...pts, q];
    if (kind !== 'tone' && pts.length === 0) {
      // Seed zero neighbours so one point bends only nearby values.
      const span = kind === 'hue' ? 60 : 0.25;
      const around: CurvePoint[] = kind === 'hue'
        ? [{ x: (q.x - span + 360) % 360, y: 0 }, { x: (q.x + span) % 360, y: 0 }]
        : [{ x: q.x - span, y: 0 }, { x: q.x + span, y: 0 }].filter((o) => o.x > 0.005 && o.x < 0.995);
      next = [...next, ...around.map(tidy)];
    }
    next.sort((a, b) => a.x - b.x);
    emit(next, null);
    return next.findIndex((o) => o.x === q.x && o.y === q.y);
  };

  const move = (index: number, p: CurvePoint, key: string | null) => {
    const eps = kind === 'hue' ? 1 : 0.004;
    const lo = index > 0 ? pts[index - 1].x + eps : d.x0;
    const hi = index < pts.length - 1 ? pts[index + 1].x - eps : kind === 'hue' ? 359.5 : d.x1;
    const q = tidy({ x: Math.min(hi, Math.max(lo, p.x)), y: Math.min(d.y1, Math.max(d.y0, p.y)) });
    emit(pts.map((o, i) => (i === index ? q : o)), key);
  };

  const remove = (index: number) => {
    if (kind === 'tone' && pts.length <= 2) return;
    emit(pts.filter((_, i) => i !== index), null);
    setSelected(null);
  };

  const hit = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    const sx = r.width / W, sy = r.height / H;
    let best = -1, dist = kind === 'hue' ? 14 : 10;
    pts.forEach((p, i) => {
      const q = toPx(p);
      const dd = Math.hypot((q.x * sx) - (e.clientX - r.left), (q.y * sy) - (e.clientY - r.top));
      if (dd < dist) { dist = dd; best = i; }
    });
    return best;
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    let index = hit(e);
    if (index < 0) {
      const added = insert(fromEvent(e));
      if (added === null) return;
      index = added;
    }
    setSelected(index);
    drag.current = index;
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (kind === 'hue') setHoverHue(fromEvent(e).x);
    if (drag.current === null) return;
    move(drag.current, fromEvent(e), gestureKey);
  };
  const onPointerUp = () => { drag.current = null; };
  const onDoubleClick = (e: MouseEvent<SVGSVGElement>) => {
    const index = hit(e);
    if (index >= 0) remove(index);
  };

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === '[' || e.key === ']') {
      e.preventDefault();
      if (!pts.length) return;
      const n = sel === null ? 0 : (sel + (e.key === ']' ? 1 : -1) + pts.length) % pts.length;
      setSelected(n);
      return;
    }
    if (e.key === 'Insert' || e.key === '+') {
      e.preventDefault();
      const a = sel !== null ? pts[sel] : null;
      const b = sel !== null ? pts[sel + 1] : null;
      const x = a && b ? (a.x + b.x) / 2 : a ? Math.min(d.x1, a.x + (d.x1 - d.x0) / 8) : (d.x0 + d.x1) / 2;
      const fn = curveFunction(kind, curve);
      const added = insert({ x, y: Math.min(d.y1, Math.max(d.y0, fn(x))) });
      if (added !== null) setSelected(added);
      return;
    }
    if (sel === null) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(sel); return; }
    const sx = (d.x1 - d.x0) / 100, sy = (d.y1 - d.y0) / 100;
    const k = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    const deltas: Record<string, [number, number]> = { ArrowLeft: [-sx, 0], ArrowRight: [sx, 0], ArrowUp: [0, sy], ArrowDown: [0, -sy] };
    const delta = deltas[e.key];
    if (!delta) return;
    e.preventDefault();
    const p = pts[sel];
    move(sel, { x: p.x + delta[0] * k, y: p.y + delta[1] * k }, `${gestureKey}.key`);
  };

  const changed = JSON.stringify(pts) !== JSON.stringify(neutralPoints(kind));
  const selPoint = sel !== null ? pts[sel] : null;
  const values = useMemo(() => sliders ? bandValues(curve) : [], [sliders, curve]);
  const { scale, range, format } = hueSliderScale(id);
  const zeroY = toPx({ x: 0, y: 0 }).y;

  return (
    <div className={cx('grade-readouts grid min-w-0 content-start gap-1.5', !curve.enabled && 'opacity-60')} data-testid={`curve-${id}`} data-changed={changed || undefined}>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-ink-800 pb-1">
        <Switch checked={curve.enabled} onChange={(enabled) => onChange({ ...curve, enabled }, null)} label={t('cg.curveEnabled', { curve: label })} testId={`curve-${id}-enabled`} />
        <span className="label min-w-0 flex-1 basis-12 wrap-break-word">{label}</span>
        {!sliders && <Choice value={curve.interpolation} label={t('cg.interpolation')} testId={`curve-${id}-interp`}
          options={[{ value: 'smooth', label: t('cg.smooth') }, { value: 'linear', label: t('cg.linear') }]}
          onChange={(interpolation) => onChange({ ...curve, interpolation }, null)} />}
        <IconButton label={t('cg.resetCurve', { curve: label })} onClick={() => { onChange({ ...curve, points: neutralPoints(kind) }, null); setSelected(null); }}
          disabled={!changed} className="size-7! border border-ink-700 bg-ink-850" testId={`curve-${id}-reset`}>
          <RotateCcw className="size-3.5" />
        </IconButton>
      </div>
      {kind === 'hue' && <Choice value={mode} label={t('cg.hueMode')} testId={`curve-${id}-mode`}
        options={[{ value: 'sliders', label: t('cg.hueSliders') }, { value: 'curve', label: t('cg.hueGraph') }]}
        onChange={(next) => { modes.set(id, next); modeListeners.forEach(listener => listener()); setSelected(null); setHoverHue(null); }} />}
      {sliders ? <div className="grid gap-1.5">
        {BAND_HUES.some(hue => !canSetHuePoint(curve, hue)) && <p className="hint">{t('cg.huePointLimit', { max: MAX_CURVE_POINTS })}</p>}
        {BANDS.map((band, i) => <GradeSlider key={band} label={t(`cg.band.${band}`)} swatch={hueColor(BAND_HUES[i])}
          testId={`curve-${id}-band-${band}`} value={values[i] * scale} range={range} disabled={!canSetHuePoint(curve, BAND_HUES[i])}
          format={format} track={`linear-gradient(90deg, ${hueColor(BAND_HUES[i] - 20, 0.4)}, ${hueColor(BAND_HUES[i])}, ${hueColor(BAND_HUES[i] + 20, 0.85)})`}
          onChange={(v) => onChange(changeBand(curve, i, v / scale), `${gestureKey}.band.${band}`)} />)}
      </div> : <>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        role="application"
        tabIndex={0}
        aria-label={t('cg.curveGraph', { curve: label })}
        aria-describedby={`curve-${id}-help`}
        data-testid={`curve-${id}-graph`}
        className="aspect-square w-full cursor-crosshair touch-none select-none rounded-md border border-ink-700 outline-offset-2"
        style={{ background: background ?? 'linear-gradient(to top right, #15171b, #23262c)' }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onPointerLeave={() => setHoverHue(null)} onContextMenu={(e) => {
          const index = hit(e);
          if (index >= 0) { e.preventDefault(); remove(index); }
        }}
        onDoubleClick={onDoubleClick} onKeyDown={onKeyDown}
      >
        {background && <rect width={W} height={H} fill="rgba(12,13,15,0.55)" />}
        {histPath && <path d={histPath} fill={color} opacity="0.13" />}
        {[0.25, 0.5, 0.75].map((f) => (
          <g key={f} stroke="rgba(255,255,255,0.08)" strokeWidth="1">
            <line x1={f * W} x2={f * W} y1="0" y2={H} />
            <line y1={f * H} y2={f * H} x1="0" x2={W} />
          </g>
        ))}
        {kind === 'tone'
          ? <line x1="0" y1={H} x2={W} y2="0" stroke="rgba(255,255,255,0.15)" strokeDasharray="3 4" />
          : <line x1="0" y1={zeroY} x2={W} y2={zeroY} stroke="rgba(255,255,255,0.3)" strokeDasharray="3 4" />}
        <path d={path} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {pts.map((p, i) => {
          const q = toPx(p);
          return <circle key={i} cx={q.x} cy={q.y} r={i === sel ? 6 : 4.5} fill={i === sel ? color : '#15171b'} stroke={color} strokeWidth="2" />;
        })}
      </svg>
      <p id={`curve-${id}-help`} className="sr-only">{t('cg.curveHelp')}</p>
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-ink-400">
        {selPoint ? <>
          <span className="label flex items-center gap-1">{xLabel ?? t('cg.input')}
            <NumberInput value={selPoint.x} range={xRange(kind)} label={t('cg.pointX', { curve: label })} onChange={(x) => sel !== null && move(sel, { ...selPoint, x }, null)}
              testId={`curve-${id}-x`} className="w-14!" />
          </span>
          <span className="label flex items-center gap-1">{yLabel ?? t('cg.output')}
            <NumberInput value={selPoint.y} range={yRange(kind)} label={t('cg.pointY', { curve: label })} onChange={(y) => sel !== null && move(sel, { ...selPoint, y }, null)}
              testId={`curve-${id}-y`} className="w-14!" />
          </span>
        </> : kind === 'hue' && hoverHue !== null ? <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: hueColor(hoverHue) }} />
          {t(`cg.band.${BANDS[nearestBand(hoverHue)]}`)} {Math.round(hoverHue)}°
        </span> : <span>{t('cg.curveEmptyHint')}</span>}
      </div>
      </>}
    </div>
  );
}
