import { ChevronRight, Cpu, Gpu } from 'lucide-react';
import type { TFunc } from '../i18n/en';
import { formatGiB, type HardwareSummary } from '../lib/hardware';
import type { Route } from '../router';
import { useApp } from '../state/app';
import { useLiveMetrics } from '../state/live-metrics';
import { formatPercent, hasMetric, UsageBar } from './live-metrics-ui';

declare const __APP_VERSION__: string;

const chip = 'items-center gap-1.5 border border-ink-700/80 bg-ink-850 px-2 py-1 text-xs whitespace-nowrap';

function StatusDot({ tone }: { tone: 'hardware' | 'software' | 'neutral' }) {
  const color = { hardware: 'bg-emerald-400', software: 'bg-amber-400', neutral: 'bg-ink-500' }[tone];
  return <span className={`size-1.5 shrink-0 rounded-full ${color}`} aria-hidden="true" />;
}

function StatusUsage({ value, testId }: { value: number; testId: string }) {
  const { t } = useApp();
  return (
    <span data-testid={testId} className="mono ml-auto flex shrink-0 items-center gap-1.5 border-l border-ink-700 pl-2 text-[11px] text-accent-300 tabular-nums">
      <UsageBar value={value} className="w-7 !bg-ink-700" />
      <span className="w-[4ch] text-right">{formatPercent(value, t)}</span>
    </span>
  );
}

function gpuDisplay(gpu: HardwareSummary['gpu'], t: TFunc) {
  const name = gpu?.name || gpu?.vendor || '';
  if (!gpu) return { label: t('hardware.gpuMissing'), name, tone: 'neutral' } as const;
  if (gpu.software) return { label: t('hardware.softwareRendering'), name, tone: 'software' } as const;
  return { label: name || t('hardware.gpu'), name, tone: 'hardware' } as const;
}

export function MobileGpuStatus() {
  const { hardware, t } = useApp();
  const { label, name, tone } = gpuDisplay(hardware?.gpu ?? null, t);

  return (
    <span className="hidden min-w-0 items-center gap-1.5 text-xs text-ink-300 min-[22rem]:inline-flex"
      title={[label, name && name !== label ? name : ''].filter(Boolean).join(' · ')}>
      <StatusDot tone={tone} />
      <span className="truncate">{label}</span>
    </span>
  );
}

export function DesktopStatusBar({ route }: { route: Route }) {
  const { hardware, native, prefs, updatePrefs, t } = useApp();
  const { latest, available, error } = useLiveMetrics(prefs.overlay !== 'off');
  const live = prefs.overlay !== 'off' && available && !error ? latest : null;
  const cpuUsage = live?.cpu?.usage;
  const gpu = hardware?.gpu ?? null;
  const liveGpu = live?.gpus?.find((sample) => sample?.name && sample.name === gpu?.name) ?? live?.gpus?.[0];
  const gpuUsage = liveGpu?.usage;
  const cpu = hardware?.cpu;
  const { label: gpuLabel, name: gpuName, tone: gpuTone } = gpuDisplay(gpu, t);
  const softwareName = gpu?.software && gpuName;
  const vram = formatGiB(gpu?.vramBytes);
  const otherGpus = hardware?.otherGpus.map((otherGpu) => {
    const size = formatGiB(otherGpu.vramBytes);
    return [otherGpu.name, otherGpu.vendor, size && t('hardware.vram', { size })].filter(Boolean).join(' · ');
  });
  const gpuTitle = [
    gpuLabel, softwareName, gpu?.vendor !== gpuLabel && gpu?.vendor, gpu?.architecture, vram && t('hardware.vram', { size: vram }),
    otherGpus?.length && [t('hardware.otherGpus'), ...otherGpus].join('\n'),
  ].filter(Boolean).join('\n');

  const threads = cpu?.threads ? t('hardware.threads', { count: cpu.threads }) : '';
  const cpuLabel = cpu?.name || threads || t('f.unknown');
  const ram = formatGiB(hardware?.memoryBytes);
  const cpuTitle = [cpuLabel, cpu?.name && threads, ram && `${t('hardware.memory')} · ${ram}`, hardware?.os]
    .filter(Boolean).join('\n');
  const pageTitle = t(`nav.${route}`);

  return (
    <header data-testid="status-bar"
      className="sticky top-0 z-30 hidden h-12 min-w-0 items-center justify-between gap-4 border-b border-ink-800 bg-ink-900/95 px-7 backdrop-blur lg:flex">
      <span className="min-w-0 truncate text-sm font-semibold text-ink-100" title={pageTitle}>{pageTitle}</span>
      <div className="flex min-w-0 items-center gap-2">
        <span data-testid="status-gpu" className={`${chip} inline-flex min-w-0 max-w-60 rounded-md text-ink-200 xl:max-w-96`} title={gpuTitle}>
          <StatusDot tone={gpuTone} />
          <Gpu className="size-3.5 shrink-0 text-ink-400" aria-hidden="true" />
          <span className="min-w-0 truncate">{gpuLabel}{softwareName && ` · ${softwareName}`}</span>
          {gpu?.architecture && <span className="hidden max-w-20 shrink-0 truncate border-l border-ink-700 pl-1.5 text-ink-400 min-[72rem]:inline">{gpu.architecture}</span>}
          {hasMetric(gpuUsage) && <StatusUsage value={gpuUsage} testId="status-gpu-usage" />}
        </span>
        <span data-testid="status-cpu" className={`${chip} ${hasMetric(cpuUsage) ? 'inline-flex' : 'hidden'} min-w-0 max-w-52 rounded-md text-ink-200 xl:inline-flex xl:max-w-80`} title={cpuTitle}>
          <Cpu className="size-3.5 shrink-0 text-ink-400" aria-hidden="true" />
          <span className="sr-only">{t('hardware.cpu')} </span>
          <span className="truncate">{cpuLabel}</span>
          {hasMetric(cpuUsage) && <StatusUsage value={cpuUsage} testId="status-cpu-usage" />}
        </span>
        <a href="#/engine" data-testid="status-engine"
          className={`${chip} inline-flex shrink-0 rounded-full font-medium ${native ? 'text-emerald-300' : 'text-ink-300'} hover:border-ink-500 hover:bg-ink-800`}>
          {native && <StatusDot tone="hardware" />}
          {t(native ? 'status.engine.native' : 'status.engine.browser')}
        </a>
        <select data-testid="status-lang" aria-label={t('status.language')} value={prefs.lang}
          onChange={(event) => updatePrefs({ lang: event.currentTarget.value === 'vi' ? 'vi' : 'en' })}
          className="h-7 shrink-0 rounded-md border border-ink-700/80 bg-ink-850 px-1.5 text-xs text-ink-200 hover:border-ink-500">
          <option value="en">{t('settings.language.en')}</option>
          <option value="vi">{t('settings.language.vi')}</option>
        </select>
        <span data-testid="status-version" className="mono shrink-0 text-[11px] text-ink-400">{t('status.version', { version: __APP_VERSION__ })}</span>
      </div>
    </header>
  );
}

export function SidebarEngineCard({ closeMenu }: { closeMenu: () => void }) {
  const { native, t } = useApp();
  const version = native?.ffmpegVersion.match(/^ffmpeg version\s+n?(\d+(?:\.\d+)*)\b/i)?.[1] ?? '';
  const engine = native ? t('status.engine.ffmpeg', { version }).trimEnd() : t('eng.wasm');

  return (
    <a href="#/engine" onClick={closeMenu} className="block rounded-lg border border-ink-700/80 bg-ink-950/60 px-3 py-2.5 hover:border-ink-500 hover:bg-ink-850"
      title={`${engine}\n${t('app.localHint')}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="kicker !text-[10px]">{t('eng.label')}</span>
        {native?.desktop && <span className="rounded border border-emerald-400/25 bg-emerald-400/10 px-1.5 text-[10px] text-emerald-300">{t('status.desktop')}</span>}
      </div>
      <div className="mt-1 flex min-w-0 items-center gap-2 text-xs font-medium text-ink-100">
        <StatusDot tone={native ? 'hardware' : 'neutral'} />
        <span className="flex-1 truncate">{engine}</span>
        <ChevronRight className="size-3.5 shrink-0 text-ink-400" aria-hidden="true" />
      </div>
      <div className="mt-1 pl-3.5 text-[11px] leading-snug text-ink-400">{t('app.local')}</div>
    </a>
  );
}
