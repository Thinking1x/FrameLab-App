/** Workspace layout helpers: persisted panel sizes and keyboard-accessible splitters. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from '../ui';

const KEY = 'framelab.grading.workspace';

export const PREVIEW_QUALITIES = [640, 960, 1280, 1920, 2560, 3840, 'source'] as const;
export type PreviewQuality = (typeof PREVIEW_QUALITIES)[number];
export const qualityFromOption = (value: string) => PREVIEW_QUALITIES.find(q => String(q) === value) ?? 1280;
export type GradeExportEngine = 'ffmpeg' | 'gpu';

export interface WorkspacePrefs {
  sidebar: boolean;
  inspector: boolean;
  bottom: boolean;
  sidebarW: number;
  inspectorW: number;
  bottomH: number;
  /** Long side of the preview processing size. */
  quality: PreviewQuality;
  /** Scope refresh interval while playing (ms). */
  scopeInterval: 60 | 120 | 250;
  decode: 'auto' | 'bt709' | 'bt601';
  exportEngine: GradeExportEngine;
  scopes: { kind: 'histogram' | 'waveform' | 'parade' | 'vectorscope'; which: 'graded' | 'original' }[];
}

export const DEFAULT_WORKSPACE: WorkspacePrefs = {
  sidebar: true, inspector: true, bottom: true, sidebarW: 230, inspectorW: 320, bottomH: 260, quality: 1280, scopeInterval: 120, decode: 'auto', exportEngine: 'ffmpeg',
  scopes: [{ kind: 'waveform', which: 'graded' }, { kind: 'vectorscope', which: 'graded' }],
};

function load(): WorkspacePrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<WorkspacePrefs> | null;
    if (!raw || typeof raw !== 'object') return DEFAULT_WORKSPACE;
    const n = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
    const pick = <T,>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
    const kinds = ['histogram', 'waveform', 'parade', 'vectorscope'] as const;
    const scopes = Array.isArray(raw.scopes) && raw.scopes.length === 2
      ? raw.scopes.map((s, i) => ({ kind: pick(s?.kind, kinds, DEFAULT_WORKSPACE.scopes[i].kind), which: pick(s?.which, ['graded', 'original'] as const, 'graded') }))
      : DEFAULT_WORKSPACE.scopes;
    return {
      sidebar: raw.sidebar !== false, inspector: raw.inspector !== false, bottom: raw.bottom !== false,
      sidebarW: n(raw.sidebarW, 200, 420, DEFAULT_WORKSPACE.sidebarW),
      inspectorW: n(raw.inspectorW, 270, 520, DEFAULT_WORKSPACE.inspectorW),
      bottomH: n(raw.bottomH, 180, 640, DEFAULT_WORKSPACE.bottomH),
      quality: pick(raw.quality, PREVIEW_QUALITIES, 1280),
      scopeInterval: pick(raw.scopeInterval, [60, 120, 250] as const, 120),
      decode: pick(raw.decode, ['auto', 'bt709', 'bt601'] as const, 'auto'),
      exportEngine: pick(raw.exportEngine, ['ffmpeg', 'gpu'] as const, DEFAULT_WORKSPACE.exportEngine),
      scopes,
    };
  } catch {
    return DEFAULT_WORKSPACE;
  }
}

export function useWorkspacePrefs() {
  const [prefs, setPrefs] = useState<WorkspacePrefs>(load);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage may be unavailable */ }
  }, [prefs]);
  return [prefs, (patch: Partial<WorkspacePrefs>) => setPrefs((p) => ({ ...p, ...patch }))] as const;
}

/**
 * Drag handle between panels. `direction` is the axis the size grows along;
 * `invert` when dragging towards negative coordinates grows the panel.
 */
export function Splitter({ label, value, min, max, onChange, direction, invert, testId, className }: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void; direction: 'x' | 'y'; invert?: boolean; testId?: string; className?: string;
}) {
  const start = useRef<{ p: number; v: number } | null>(null);
  const clampV = (v: number) => Math.round(Math.min(max, Math.max(min, v)));
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { p: direction === 'x' ? e.clientX : e.clientY, v: value };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s) return;
    const d = (direction === 'x' ? e.clientX : e.clientY) - s.p;
    onChange(clampV(s.v + (invert ? -d : d)));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const grow = direction === 'x' ? (invert ? 'ArrowLeft' : 'ArrowRight') : (invert ? 'ArrowUp' : 'ArrowDown');
    const shrink = direction === 'x' ? (invert ? 'ArrowRight' : 'ArrowLeft') : (invert ? 'ArrowDown' : 'ArrowUp');
    const step = e.shiftKey ? 64 : 16;
    if (e.key === grow) { e.preventDefault(); onChange(clampV(value + step)); }
    else if (e.key === shrink) { e.preventDefault(); onChange(clampV(value - step)); }
    else if (e.key === 'Home') { e.preventDefault(); onChange(min); }
    else if (e.key === 'End') { e.preventDefault(); onChange(max); }
  };
  return (
    <div role="separator" tabIndex={0} aria-label={label} aria-orientation={direction === 'x' ? 'vertical' : 'horizontal'}
      aria-valuenow={value} aria-valuemin={min} aria-valuemax={max} data-testid={testId}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onLostPointerCapture={() => { start.current = null; }} onKeyDown={onKeyDown}
      className={cx('group relative z-10 hidden shrink-0 touch-none bg-ink-800 outline-offset-[-2px] transition-colors hover:bg-accent-400/45 focus-visible:bg-accent-400/55 motion-reduce:transition-none lg:flex lg:items-center lg:justify-center',
        direction === 'x' ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize', className)}>
      <span aria-hidden="true" className={cx('rounded-full bg-ink-600 transition-colors group-hover:bg-accent-300 motion-reduce:transition-none', direction === 'x' ? 'h-6 w-0.5' : 'h-0.5 w-6')} />
    </div>
  );
}
