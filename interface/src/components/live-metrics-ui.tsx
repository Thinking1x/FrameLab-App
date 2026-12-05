import type { TFunc } from '../i18n/en';
import { HISTORY_LENGTH, type MetricsSample } from '../lib/live-metrics';
import { useApp } from '../state/app';

export function hasMetric(value: number | null | undefined): value is number {
  return value != null && Number.isFinite(value);
}

export function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function formatPercent(value: number, t: TFunc): string {
  return t('metrics.percent', { value: Math.round(clampPercent(value)) });
}

export function UsageBar({ value, className = '' }: { value: number; className?: string }) {
  return (
    <span className={`block h-1 overflow-hidden rounded-full bg-ink-800 ${className}`} aria-hidden="true">
      <span className="block h-full rounded-full bg-current" style={{ width: `${clampPercent(value)}%` }} />
    </span>
  );
}

const SERIES = [
  { label: 'hardware.cpu', color: 'text-sky-300', usage: (sample: MetricsSample) => sample.cpu?.usage },
  { label: 'hardware.gpu', color: 'text-accent-400', usage: (sample: MetricsSample) => sample.gpus?.[0]?.usage },
] as const;

const CHART_WIDTH = 300;

function historySegments(history: MetricsSample[], usage: (sample: MetricsSample) => number | null | undefined) {
  const segments: { x: number; y: number }[][] = [];
  let segment: { x: number; y: number }[] = [];
  const offset = HISTORY_LENGTH - history.length;
  history.forEach((sample, index) => {
    const value = usage(sample);
    if (!hasMetric(value)) {
      segment = [];
      return;
    }
    if (segment.length === 0) segments.push(segment);
    segment.push({
      x: (offset + index) * CHART_WIDTH / (HISTORY_LENGTH - 1),
      y: 100 - clampPercent(value),
    });
  });
  return segments;
}

export function UsageHistory({ history, compact = false }: { history: MetricsSample[]; compact?: boolean }) {
  const { t } = useApp();
  const series = SERIES.map((line) => ({
    ...line,
    segments: historySegments(history, line.usage),
  })).filter(({ segments }) => segments.length > 0);
  if (series.length === 0) return null;

  return (
    <figure className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-400">
        <span className={compact ? 'sr-only' : undefined}>{t('metrics.history', { seconds: HISTORY_LENGTH })}</span>
        <span className="flex gap-3">
          {series.map(({ label, color }) => (
            <span className="inline-flex items-center gap-1.5" key={label}>
              <span className={`h-0.5 w-3 rounded bg-current ${color}`} aria-hidden="true" />
              {t(label)}
            </span>
          ))}
        </span>
      </figcaption>
      <div className="overflow-hidden rounded border border-ink-800 bg-ink-950/70 px-1 py-0.5">
        <svg viewBox={`-2 -2 ${CHART_WIDTH + 4} 104`} preserveAspectRatio="none"
          className={`block w-full ${compact ? 'h-7' : 'h-32'}`} aria-hidden="true">
          {(compact ? [50] : [25, 50, 75]).map((y) => (
            <line key={y} x1="0" x2={CHART_WIDTH} y1={y} y2={y} className="stroke-ink-800"
              vectorEffect="non-scaling-stroke" />
          ))}
          {series.map(({ label, color, segments }) => (
            <g key={label} className={color}>
              {segments.map((points) => points.length === 1 ? (
                <circle key={points[0].x} cx={points[0].x} cy={points[0].y} r="2" fill="currentColor" />
              ) : (
                <polyline key={points[0].x} points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
                  fill="none" stroke="currentColor" strokeWidth={compact ? 1 : 1.5} strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke" />
              ))}
            </g>
          ))}
        </svg>
      </div>
    </figure>
  );
}
