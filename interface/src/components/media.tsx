import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { FileVideo, Loader2, UploadCloud } from 'lucide-react';
import { useApp } from '../state/app';
import { fmtBitrate, fmtBytes, fmtDuration, fmtFps } from '../lib/format';
import { primaryAudio, primaryVideo, type Mp4Info } from '../lib/mp4/inspect';
import { readiness, readinessScore } from '../lib/readiness';
import type { MessageKey } from '../i18n/en';
import { cx, Stat, StatusIcon } from './ui';

export const VIDEO_ACCEPT = 'video/mp4,video/quicktime,video/x-m4v,.mp4,.mov,.m4v';

export function DropZone({ onFiles, multiple, compact, busy, hint, testId = 'dropzone' }: {
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  compact?: boolean;
  busy?: boolean;
  hint?: string;
  testId?: string;
}) {
  const { t } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const handle = useCallback(
    (list: FileList | null) => {
      const files = Array.from(list ?? []);
      if (files.length) onFiles(multiple ? files : [files[0]]);
    },
    [onFiles, multiple],
  );
  return (
    <div
      data-testid={testId}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        handle(e.dataTransfer.files);
      }}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      role="button"
      tabIndex={0}
      className={cx(
        'group flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed text-center transition motion-reduce:transition-none',
        compact ? 'gap-2 px-4 py-4' : 'min-h-40 gap-3 px-5 py-6 sm:min-h-52',
        over
          ? 'border-accent-300 bg-accent-400/15 ring-2 ring-inset ring-accent-400/50'
          : 'border-ink-700 bg-ink-950/55 hover:border-accent-400/55 hover:bg-ink-950/80',
      )}
    >
      <input
        ref={input}
        type="file"
        accept={VIDEO_ACCEPT}
        multiple={multiple}
        className="hidden"
        data-testid={`${testId}-input`}
        onChange={(e) => {
          handle(e.target.files);
          e.target.value = '';
        }}
      />
      <div className={cx('grid place-items-center rounded-full border border-ink-700 bg-ink-850 text-accent-300 transition group-hover:scale-105 group-hover:border-accent-400/40 motion-reduce:transition-none', compact ? 'h-9 w-9' : 'h-11 w-11')}>
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <UploadCloud className="h-5 w-5" />}
      </div>
      <div>
        <div className="text-sm font-medium text-ink-100">{busy ? t('drop.inspecting') : multiple ? t('drop.multi') : t('drop.title')}</div>
        <div className="mt-0.5 text-xs text-ink-400">{hint ?? t('drop.hint')}</div>
      </div>
      {!compact && <span className="btn-secondary pointer-events-none mt-1 text-xs">{t('drop.browse')}</span>}
    </div>
  );
}

export function PhonePreview({ src, label, testId, poster }: { src: string | null; label?: ReactNode; testId?: string; poster?: ReactNode }) {
  return (
    <figure className="flex flex-col items-center gap-2" data-testid={testId}>
      <div className="phone-notch relative aspect-[9/19.5] w-full max-w-[230px] overflow-hidden rounded-[2rem] border-[5px] border-ink-750 bg-black shadow-[0_20px_50px_-12px_rgba(0,0,0,0.85)] ring-1 ring-white/10">
        {src ? (
          <video src={src} className="h-full w-full object-contain" controls playsInline muted loop preload="metadata" />
        ) : (
          <div className="grid h-full place-items-center px-6 text-center text-xs text-ink-500">{poster ?? <FileVideo className="h-8 w-8" />}</div>
        )}
      </div>
      {label && <figcaption className="kicker">{label}</figcaption>}
    </figure>
  );
}

export function CompareSlider({ before, after, labels }: { before: string; after: string; labels: [string, string] }) {
  const [pos, setPos] = useState(50);
  return (
    <div className="relative select-none overflow-hidden rounded-xl border border-ink-700 bg-black" data-testid="compare-slider">
      <img src={after} alt={labels[1]} className="block max-h-[480px] w-full object-contain" draggable={false} />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} alt={labels[0]} className="block max-h-[480px] w-full object-contain" draggable={false} />
      </div>
      <div className="pointer-events-none absolute inset-y-0" style={{ left: `${pos}%` }}>
        <div className="h-full w-0.5 bg-accent-300 shadow-[0_0_12px_var(--color-accent-500)]" />
      </div>
      <span className="absolute left-3 top-3 rounded-md border border-white/10 bg-ink-950/85 px-2 py-0.5 text-[11px] font-medium text-ink-200">{labels[0]}</span>
      <span className="absolute right-3 top-3 rounded-md border border-accent-400/30 bg-ink-950/85 px-2 py-0.5 text-[11px] font-medium text-accent-300">{labels[1]}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        aria-label="Compare"
        onChange={(e) => setPos(Number(e.target.value))}
        className="absolute inset-x-0 bottom-2 mx-auto w-2/3 opacity-80 focus-visible:opacity-100 focus-visible:outline-offset-0 focus-visible:ring-4 focus-visible:ring-ink-950"
      />
    </div>
  );
}

export function SourceStats({ info, testId = 'source-stats' }: { info: Mp4Info; testId?: string }) {
  const { t } = useApp();
  const v = primaryVideo(info);
  const a = primaryAudio(info);
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" data-testid={testId}>
      <Stat label={t('stat.resolution')} value={v?.video ? `${v.video.displayWidth} × ${v.video.displayHeight}` : '—'} sub={v?.video?.aspectRatio} testId="stat-resolution" />
      <Stat label={t('stat.fps')} value={fmtFps(v?.video?.fps.timing || v?.video?.fps.average)} sub={v?.video?.fps.mode} testId="stat-fps" />
      <Stat label={t('stat.codec')} value={v?.codecName.split(' / ')[0] ?? '—'} sub={v?.video?.profile} testId="stat-codec" />
      <Stat label={t('stat.bitrate')} value={fmtBitrate(v?.bitrate)} sub={`${t('stat.duration')} ${fmtDuration(info.durationSec)}`} testId="stat-bitrate" />
      <Stat label={t('stat.audio')} value={a ? a.codecName : t('stat.none')} sub={a?.audio ? `${a.audio.sampleRate / 1000} kHz · ${fmtBitrate(a.bitrate)}` : undefined} testId="stat-audio" />
      <Stat label={t('stat.size')} value={fmtBytes(info.fileSize)} sub={`${info.container} · ${info.fastStart ? 'fast start' : 'moov at end'}`} testId="stat-size" />
    </div>
  );
}

export function ReadinessList({ info, compact }: { info: Mp4Info; compact?: boolean }) {
  const { t } = useApp();
  const items = readiness(info);
  const score = readinessScore(items);
  return (
    <div data-testid="readiness">
      <div className="mb-3 flex items-center gap-3">
        <div className="relative h-11 w-11">
          <svg viewBox="0 0 36 36" className="h-11 w-11 -rotate-90">
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--color-ink-700)" strokeWidth="3" />
            <circle
              cx="18" cy="18" r="15.5" fill="none" strokeWidth="3" strokeLinecap="round"
              stroke={score >= 80 ? '#34d399' : score >= 55 ? '#fbbf24' : '#f87171'}
              strokeDasharray={`${(score / 100) * 97.4} 97.4`}
            />
          </svg>
          <span className="mono absolute inset-0 grid place-items-center text-[11px] font-semibold">{score}</span>
        </div>
        <div className="text-sm text-ink-300">{t('ins.score')}</div>
      </div>
      <ul className={cx('grid gap-1.5', !compact && 'sm:grid-cols-2')}>
        {items.map((i) => (
          <li key={i.id} className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-[13px] text-ink-200 hover:bg-ink-850" data-status={i.status} data-id={i.id}>
            <StatusIcon status={i.status} className="mt-0.5" />
            <span>{t(i.key as MessageKey, i.params)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LogPanel({ lines }: { lines: string[] }) {
  const { t } = useApp();
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [lines]);
  return (
    <pre ref={ref} data-testid="log-panel" className="scrollbar-thin mono max-h-56 overflow-auto rounded-lg border border-ink-700 bg-ink-950 p-3 text-[11px] leading-relaxed text-ink-400">
      {lines.length ? lines.join('\n') : t('log.empty')}
    </pre>
  );
}
