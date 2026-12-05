import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { formatUsage } from '../lib/live-metrics';
import { useApp } from '../state/app';
import { usePerformanceOverlay } from '../state/live-metrics';
import { clampPercent, formatPercent, hasMetric, UsageBar, UsageHistory } from './live-metrics-ui';

function OverlayRow({ label, color, values, children, testId }: {
  label: string;
  color: string;
  values: string[];
  children?: ReactNode;
  testId?: string;
}) {
  const shown = values.filter(Boolean);
  if (shown.length === 0 && !children) return null;

  return (
    <div className="grid grid-cols-[6ch_minmax(0,1fr)] gap-x-2" data-testid={testId}>
      <dt className={`font-semibold ${color}`}>{label}</dt>
      <dd className="min-w-0">
        {shown.length > 0 && (
          <span className="flex flex-wrap gap-x-2.5">
            {shown.map((value) => <span key={value} className="whitespace-nowrap">{value}</span>)}
          </span>
        )}
        {children}
      </dd>
    </div>
  );
}

export function PerformanceOverlay() {
  const { t, updatePrefs } = useApp();
  const { visible, latest, history } = usePerformanceOverlay();
  if (!visible || !latest) return null;

  const gpu = latest.gpus?.[0];
  const moreGpus = (latest.gpus?.length ?? 0) - 1;
  const job = latest.jobs?.[0];
  const progress = hasMetric(job?.progress) ? clampPercent(job.progress * 100) : null;
  const percent = (value: number) => formatPercent(value, t);
  const vram = formatUsage(gpu?.vramUsedBytes, gpu?.vramBytes);

  return (
    <section data-testid="perf-overlay" aria-label={t('settings.overlay')}
      className="pointer-events-none fixed top-14 right-7 z-20 hidden w-[22rem] rounded-lg border border-ink-700/90 bg-ink-950/90 p-2.5 font-mono text-[11px] leading-4 text-ink-100 shadow-lg backdrop-blur-sm lg:block">
      <button type="button" data-testid="perf-overlay-hide" aria-label={t('metrics.hide')}
        title={t('metrics.hideHint')} onClick={() => updatePrefs({ overlay: 'off' })}
        className="pointer-events-auto absolute top-1.5 right-1.5 grid size-6 place-items-center rounded text-ink-400 hover:bg-ink-800 hover:text-ink-100">
        <X className="size-3.5" aria-hidden="true" />
      </button>
      <dl className="min-h-5 space-y-1 pr-6">
        <OverlayRow label={t('hardware.gpu')} color="text-accent-300" values={[
          hasMetric(gpu?.usage) ? percent(gpu.usage) : '',
          hasMetric(gpu?.engines?.['3d']) ? t('metrics.labelValue', { label: t('metrics.3d'), value: percent(gpu.engines['3d']) }) : '',
          hasMetric(gpu?.engines?.video) ? t('metrics.labelValue', { label: t('metrics.vid'), value: percent(gpu.engines.video) }) : '',
          vram ? t('metrics.labelValue', { label: t('metrics.vram'), value: vram }) : '',
          moreGpus > 0 ? t('metrics.moreGpus', { count: moreGpus }) : '',
        ]} />
        <OverlayRow label={t('hardware.cpu')} color="text-sky-300" values={[
          hasMetric(latest.cpu?.usage) ? percent(latest.cpu.usage) : '',
          hasMetric(latest.cpu?.clockMHz) ? t('metrics.ghz', { value: (latest.cpu.clockMHz / 1000).toFixed(1) }) : '',
        ]} />
        <OverlayRow label={t('metrics.ram')} color="text-amber-300" values={[
          formatUsage(latest.memory?.usedBytes, latest.memory?.totalBytes),
        ]} />
        {job && (
          <>
            <OverlayRow label={t('metrics.enc')} color="text-emerald-300" testId="perf-overlay-enc" values={[
              hasMetric(job.fps) ? t('metrics.fps', { value: Number(job.fps.toFixed(1)) }) : '',
              hasMetric(job.speed) ? t('metrics.speed', { value: job.speed.toFixed(2) }) : '',
              hasMetric(job.bitrateKbps) ? t('metrics.bitrate', { value: (job.bitrateKbps / 1000).toFixed(1) }) : '',
              job.pass ? t('metrics.pass', { pass: job.pass }) : '',
            ]}>
              {progress !== null && (
                <span className="flex items-center gap-2" role="progressbar" aria-label={t('metrics.progress')}
                  aria-valuenow={Math.round(progress)}>
                  <UsageBar value={progress} className="w-24 text-emerald-300" />
                  <span>{percent(progress)}</span>
                </span>
              )}
            </OverlayRow>
            <OverlayRow label={t('metrics.ffmpeg')} color="text-violet-300" values={[
              hasMetric(job.cpu) ? t('metrics.labelValue', { label: t('hardware.cpu'), value: percent(job.cpu) }) : '',
              hasMetric(job.memoryBytes) ? t('metrics.mib', { value: (job.memoryBytes / 2 ** 20).toFixed(1) }) : '',
            ]} />
          </>
        )}
      </dl>
      <div className="mt-1.5 empty:hidden"><UsageHistory history={history} compact /></div>
    </section>
  );
}
