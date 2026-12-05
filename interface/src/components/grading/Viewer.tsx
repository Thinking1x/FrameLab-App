/**
 * Grading viewer: decodes the clip in a <video>, uploads frames to the
 * renderer (WebGL2, or Canvas 2D without it) and draws the graded image with
 * the compare modes, zoom/pan, a draggable split and an eyedropper. The grade
 * is baked to LUTs and masks in a worker (latest request wins).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type WheelEvent } from 'react';
import { Camera, ChevronLeft, ChevronRight, Maximize, Minimize, Pause, Play, Repeat, Volume2, VolumeX } from 'lucide-react';
import { BakeClient } from '../../lib/grading/bake-client';
import type { MatrixId } from '../../lib/grading/color-math';
import type { GradeConfig, StageId } from '../../lib/grading/config';
import type { LutData } from '../../lib/grading/cube';
import { CpuGradeRenderer } from '../../lib/grading/cpu-renderer';
import { GlGradeRenderer, type CompareMode, type GradeRenderer, type ViewState } from '../../lib/grading/gl-renderer';
import type { SourceColor } from '../../lib/grading/pipeline';
import { fmtDuration } from '../../lib/format';
import { useApp } from '../../state/app';
import { cx } from '../ui';
import type { ViewerBridge } from './bridge';
import { PREVIEW_QUALITIES, qualityFromOption, type PreviewQuality } from './layout';
import { Choice, IconButton } from './controls';

export const ZOOMS = [0, 0.25, 0.5, 1, 2, 4] as const;

export function processingSize(width: number, height: number, quality: PreviewQuality, limits: readonly [number, number]) {
  const longSide = quality === 'source' ? Infinity : quality;
  const k = Math.min(1, longSide / Math.max(width, height), limits[0] / width, limits[1] / height);
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

export interface ViewerProps {
  src: string | null;
  source: SourceColor;
  /** How the browser decoded the video (null: the pixels already are the source signal). */
  decoded: { matrix: MatrixId; fullRange: boolean } | null;
  fps: number;
  grade: GradeConfig;
  luts: Record<string, LutData>;
  bypass: Partial<Record<StageId, boolean>>;
  maskPreview: string | null;
  view: ViewState;
  onView: (v: ViewState) => void;
  /** Long side of the processing size in pixels. */
  quality: PreviewQuality;
  onQuality: (quality: PreviewQuality) => void;
  bridge: ViewerBridge;
  picking: boolean;
  onPick: (u: number, v: number) => void;
  onDecodeError: () => void;
  onSnapshot: () => void;
  notice?: ReactNode;
}

export function Viewer(props: ViewerProps) {
  const { t } = useApp();
  const { src, view, onView, bridge, picking } = props;
  const container = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const renderer = useRef<GradeRenderer | null>(null);
  const uploadCanvas = useRef<HTMLCanvasElement | null>(null);
  const bake = useRef<BakeClient | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const propsRef = useRef(props);
  propsRef.current = props;
  const [basic, setBasic] = useState(false);
  const [paused, setPaused] = useState(true);
  const [muted, setMuted] = useState(true);
  const [loop, setLoop] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [videoSize, setVideoSize] = useState({ w: 0, h: 0 });
  const [baking, setBaking] = useState(false);
  const [bakeError, setBakeError] = useState('');
  const [expanded, setExpanded] = useState<'fullscreen' | 'window'>();
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const tRef = useRef(t);
  tRef.current = t;

  const draw = useCallback(() => {
    const r = renderer.current;
    if (!r) return;
    r.render(viewRef.current);
    bridge.notify();
  }, [bridge]);

  // Renderer lifetime.
  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let r: GradeRenderer;
    try {
      r = GlGradeRenderer.supported() ? new GlGradeRenderer(c) : new CpuGradeRenderer(c);
    } catch {
      r = new CpuGradeRenderer(c);
    }
    setBasic(!r.spatialEffects);
    renderer.current = r;
    bridge.renderer = r;
    bake.current = new BakeClient();
    const lost = (e: Event) => { e.preventDefault(); setBakeError(tRef.current('cg.contextLost')); };
    c.addEventListener('webglcontextlost', lost);
    return () => {
      c.removeEventListener('webglcontextlost', lost);
      bake.current?.dispose();
      bake.current = null;
      r.dispose();
      renderer.current = null;
      bridge.renderer = null;
    };
  }, [bridge]);

  // Canvas backing size follows the element size.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.max(1, Math.round(entry.contentRect.width * dpr));
      const h = Math.max(1, Math.round(entry.contentRect.height * dpr));
      const r = renderer.current;
      const scale = r?.spatialEffects ? Math.min(1, r.processingLimits[0] / w, r.processingLimits[1] / h) : 1;
      const next = { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
      setSize(s => s.w === next.w && s.h === next.h ? s : next);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [dpr]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !size.w) return;
    c.width = size.w;
    c.height = size.h;
    draw();
  }, [size, draw]);

  // Processing size from the decoded frame size and the quality setting.
  const proc = videoSize.w && renderer.current ? processingSize(videoSize.w, videoSize.h, props.quality, renderer.current.processingLimits) : null;

  const upload = useCallback(() => {
    const v = video.current, r = renderer.current;
    if (!v || !r || v.readyState < 2 || !v.videoWidth) return;
    const p = processingSize(v.videoWidth, v.videoHeight, propsRef.current.quality, r.processingLimits);
    r.setProcessingSize(p.width, p.height);
    bridge.width = p.width;
    bridge.height = p.height;
    bridge.time = v.currentTime;
    // A full-size video upload can exceed the GPU's texture limit even when its render targets fit.
    let frameSource: HTMLVideoElement | HTMLCanvasElement = v;
    if (r.spatialEffects && (v.videoWidth > r.processingLimits[0] || v.videoHeight > r.processingLimits[1])) {
      const c = uploadCanvas.current ??= document.createElement('canvas');
      if (c.width !== p.width || c.height !== p.height) { c.width = p.width; c.height = p.height; }
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
      frameSource = c;
    }
    r.setSource(frameSource, v.videoWidth, v.videoHeight, Math.floor(v.currentTime * (propsRef.current.fps || 30)) + 1);
    draw();
  }, [bridge, draw]);

  // Bake the grade whenever it (or what it depends on) changes.
  const { grade, luts, bypass, maskPreview, source, decoded } = props;
  useEffect(() => {
    if (!proc || !bake.current) return;
    setBaking(true);
    bake.current.bake({ grade, luts, bypass, maskPreview, source, decoded, width: proc.width, height: proc.height }, (baked) => {
      setBaking(false);
      if (baked instanceof Error) { setBakeError(baked.message); return; }
      setBakeError('');
      renderer.current?.setGrade(baked);
      draw();
    });
  }, [grade, luts, bypass, maskPreview, source, decoded, proc?.width, proc?.height, draw]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { draw(); }, [view, draw]);

  // Playback loop: upload a frame whenever the media time moves.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let raf = 0;
    let last = -1;
    const tick = () => {
      raf = 0;
      if (v.currentTime !== last) {
        last = v.currentTime;
        upload();
        setTime(v.currentTime);
      }
      if (!v.paused && !v.ended) raf = requestAnimationFrame(tick);
    };
    const start = () => { bridge.playing = true; setPaused(false); if (!raf) raf = requestAnimationFrame(tick); };
    const stop = () => { bridge.playing = false; setPaused(true); if (raf) cancelAnimationFrame(raf); raf = 0; last = -1; upload(); bridge.notify(); };
    const refresh = () => { last = v.currentTime; upload(); setTime(v.currentTime); };
    const meta = () => {
      setDuration(Number.isFinite(v.duration) ? v.duration : 0);
      setVideoSize({ w: v.videoWidth, h: v.videoHeight });
    };
    v.addEventListener('play', start);
    v.addEventListener('pause', stop);
    v.addEventListener('ended', stop);
    v.addEventListener('seeked', refresh);
    v.addEventListener('loadeddata', refresh);
    v.addEventListener('loadedmetadata', meta);
    v.addEventListener('resize', meta);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      v.removeEventListener('play', start);
      v.removeEventListener('pause', stop);
      v.removeEventListener('ended', stop);
      v.removeEventListener('seeked', refresh);
      v.removeEventListener('loadeddata', refresh);
      v.removeEventListener('loadedmetadata', meta);
      v.removeEventListener('resize', meta);
    };
  }, [upload, bridge, src]);

  // A new source resets the transport.
  useEffect(() => {
    setTime(0);
    setDuration(0);
    setPaused(true);
    setVideoSize({ w: 0, h: 0 });
  }, [src]);

  // Quality changes need a fresh upload at the new processing size.
  useEffect(() => { upload(); }, [props.quality, upload]);

  const transport = useRef({
    toggle: () => {
      const v = video.current;
      if (!v || !v.src) return;
      if (v.paused) void v.play().catch(() => undefined);
      else v.pause();
    },
    step: (frames: number) => {
      const v = video.current;
      if (!v || !Number.isFinite(v.duration)) return;
      v.pause();
      const fps = propsRef.current.fps || 30;
      // Land in the middle of the target frame so rounding never repeats a frame.
      const index = Math.round(v.currentTime * fps - 0.5) + frames;
      v.currentTime = Math.min(v.duration, Math.max(0, (index + 0.5) / fps));
    },
    seekBy: (seconds: number) => {
      const v = video.current;
      if (!v || !Number.isFinite(v.duration)) return;
      v.currentTime = Math.min(v.duration, Math.max(0, v.currentTime + seconds));
    },
    seek: (seconds: number) => {
      const v = video.current;
      if (!v || !Number.isFinite(v.duration)) return;
      v.currentTime = Math.min(v.duration, Math.max(0, seconds));
      setTime(v.currentTime);
    },
  });
  useEffect(() => {
    bridge.transport = transport.current;
    return () => { bridge.transport = null; };
  }, [bridge]);

  // Fullscreen (with a page-sized fallback when the browser refuses).
  useEffect(() => {
    const sync = () => setExpanded((prev) => (document.fullscreenElement === container.current ? 'fullscreen' : prev === 'window' ? prev : undefined));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  useEffect(() => {
    if (expanded !== 'window') return;
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setExpanded(undefined); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [expanded]);
  async function toggleFullscreen() {
    const el = container.current;
    if (!el) return;
    if (document.fullscreenElement === el) { await document.exitFullscreen(); return; }
    if (expanded === 'window') { setExpanded(undefined); return; }
    try {
      if (el.requestFullscreen) { await el.requestFullscreen(); return; }
    } catch { /* fall back to the page-sized viewer */ }
    if (el.isConnected) setExpanded('window');
  }

  // Pointer: pan when zoomed, pick with the eyedropper.
  const panning = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const rect = () => renderer.current?.layout(viewRef.current, size.w, size.h) ?? null;
  const canvasScale = size.w / (frame.current?.clientWidth || 1) || dpr;
  const imagePoint = (clientX: number, clientY: number) => {
    const c = canvas.current, r = rect();
    if (!c || !r) return null;
    const b = c.getBoundingClientRect();
    let x = (clientX - b.left) * canvasScale;
    const y = (clientY - b.top) * canvasScale;
    if (viewRef.current.mode === 'side' && x > r.areaW) x -= r.areaW;
    const u = (x - r.x) / r.w, v = (y - r.y) / r.h;
    return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { u, v } : null;
  };
  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    if (picking) {
      const p = imagePoint(e.clientX, e.clientY);
      if (p) props.onPick(p.u, p.v);
      return;
    }
    if (view.zoom > 0) {
      e.currentTarget.setPointerCapture(e.pointerId);
      panning.current = { x: e.clientX, y: e.clientY, panX: view.panX, panY: view.panY };
    }
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = panning.current, r = rect();
    if (!p || !r) return;
    const panX = Math.max(-0.5, Math.min(0.5, p.panX - ((e.clientX - p.x) * canvasScale) / r.w));
    const panY = Math.max(-0.5, Math.min(0.5, p.panY - ((e.clientY - p.y) * canvasScale) / r.h));
    onView({ ...viewRef.current, panX, panY });
  };
  const onWheel = (e: WheelEvent<HTMLCanvasElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const r = rect();
    if (!r) return;
    const current = view.zoom || r.scale;
    const next = Math.min(8, Math.max(0.05, current * (e.deltaY < 0 ? 1.25 : 0.8)));
    onView({ ...view, zoom: next });
  };

  // Split handle.
  const splitDrag = useRef(false);
  const r = size.w && videoSize.w ? rect() : null;
  const splitLeft = r ? (r.x + r.w * view.split) / canvasScale : 0;
  const moveSplit = (clientX: number) => {
    const c = canvas.current, rr = rect();
    if (!c || !rr) return;
    const b = c.getBoundingClientRect();
    const split = Math.min(1, Math.max(0, (((clientX - b.left) * canvasScale) - rr.x) / rr.w));
    onView({ ...viewRef.current, split: Math.round(split * 1000) / 1000 });
  };
  const onSplitKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      const split = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : view.split + (e.key === 'ArrowLeft' ? -step : step);
      onView({ ...view, split: Math.min(1, Math.max(0, split)) });
    }
  };

  const modes: { value: CompareMode; label: string }[] = [
    { value: 'graded', label: t('cg.modeGraded') }, { value: 'original', label: t('cg.modeOriginal') },
    { value: 'split', label: t('cg.modeSplit') }, { value: 'side', label: t('cg.modeSide') },
  ];
  const zoomLabel = (z: number) => (z === 0 ? t('cg.zoomFit') : `${Math.round(z * 100)}%`);
  const nearestZoom = ZOOMS.includes(view.zoom as (typeof ZOOMS)[number]) ? view.zoom : -1;

  return (
    <div ref={container} data-testid="grade-viewer" data-expanded={expanded}
      role={expanded === 'window' ? 'dialog' : undefined} aria-modal={expanded === 'window' || undefined} aria-label={expanded === 'window' ? t('cg.viewer') : undefined}
      className={cx('flex min-h-0 flex-col bg-ink-950', expanded === 'window' ? 'fixed inset-0 z-50' : 'h-full', expanded && 'h-dvh')}>
      <div ref={frame} className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={video} src={src ?? undefined} muted={muted} loop={loop} playsInline preload="auto" aria-hidden="true" tabIndex={-1}
          data-testid="grade-video"
          className="pointer-events-none absolute inset-0 size-full object-contain opacity-0" onError={props.onDecodeError} />
        <canvas ref={canvas} data-testid="grade-canvas" role="img" aria-label={t('cg.viewerCanvas', { mode: modes.find((m) => m.value === view.mode)?.label ?? '' })}
          className={cx('absolute inset-0 size-full', picking ? 'cursor-crosshair' : view.zoom > 0 ? 'cursor-grab active:cursor-grabbing' : '')}
          style={{ width: '100%', height: '100%' }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={() => { panning.current = null; }} onPointerCancel={() => { panning.current = null; }}
          onWheel={onWheel} />
        {view.mode === 'split' && r && (
          <div role="slider" tabIndex={0} aria-label={t('cg.splitPosition')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(view.split * 100)}
            data-testid="grade-split-handle"
            className="absolute inset-y-0 z-10 flex w-7 -translate-x-1/2 cursor-ew-resize touch-none items-center justify-center outline-offset-0 focus-visible:ring-4 focus-visible:ring-ink-950"
            style={{ left: splitLeft }}
            onKeyDown={onSplitKey}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); splitDrag.current = true; }}
            onPointerMove={(e) => { if (splitDrag.current) moveSplit(e.clientX); }}
            onLostPointerCapture={() => { splitDrag.current = false; }}>
            <span className="grid h-8 w-5 place-items-center rounded-md border border-white/50 bg-ink-950/90 text-white shadow" aria-hidden="true">
              <span className="h-3 w-1.5 border-x border-current" />
            </span>
          </div>
        )}
        {(view.mode === 'split' || view.mode === 'side') && r && <>
          <span className="pointer-events-none absolute left-3 top-3 rounded-md border border-white/10 bg-ink-950/85 px-2 py-0.5 text-[11px] font-medium text-ink-200">{t('cg.modeOriginal')}</span>
          <span className="pointer-events-none absolute right-3 top-3 rounded-md border border-accent-400/30 bg-ink-950/85 px-2 py-0.5 text-[11px] font-medium text-accent-300">{t('cg.modeGraded')}</span>
        </>}
        <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-1.5">
          {basic && <span className="rounded-md border border-amber-400/30 bg-ink-950/85 px-2 py-0.5 text-[11px] text-amber-200" data-testid="grade-basic-preview">{t('cg.basicPreview')}</span>}
          {baking && <span className="rounded-md border border-ink-700 bg-ink-950/85 px-2 py-0.5 text-[11px] text-ink-300" role="status">{t('cg.updating')}</span>}
          {maskPreview && <span className="rounded-md border border-sky-400/30 bg-ink-950/85 px-2 py-0.5 text-[11px] text-sky-200">{t('cg.maskPreviewOn')}</span>}
          {picking && <span className="rounded-md border border-accent-400/35 bg-ink-950/85 px-2 py-0.5 text-[11px] text-accent-200">{t('cg.pickHint')}</span>}
          {proc && <span className="mono rounded-md border border-ink-800 bg-ink-950/85 px-2 py-0.5 text-[11px] text-ink-400">{proc.width}×{proc.height}</span>}
        </div>
        {bakeError && <p role="alert" className="error-message absolute inset-x-4 top-12 rounded-lg border border-red-400/35 bg-ink-950/95 px-3 py-2 text-xs text-red-200">{bakeError}</p>}
        {props.notice && <div className="absolute inset-0 grid place-items-center p-6">{props.notice}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-1 border-t border-ink-800 bg-ink-900 px-2.5 py-1.5" data-testid="grade-transport">
        <IconButton label={t('cg.prevFrame')} onClick={() => transport.current.step(-1)} disabled={!duration} testId="grade-prev-frame"><ChevronLeft className="size-4" /></IconButton>
        <IconButton label={t(paused ? 'color.play' : 'color.pause')} onClick={() => transport.current.toggle()} disabled={!src || !duration} testId="grade-play">
          {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
        </IconButton>
        <IconButton label={t('cg.nextFrame')} onClick={() => transport.current.step(1)} disabled={!duration} testId="grade-next-frame"><ChevronRight className="size-4" /></IconButton>
        <input type="range" className="h-6 min-w-16 flex-1" min={0} max={duration || 1} step={0.001} value={Math.min(time, duration || 1)} disabled={!duration}
          aria-label={t('color.position')} data-testid="grade-scrub" onChange={(e) => transport.current.seek(Number(e.target.value))} />
        <span className="mono whitespace-nowrap px-1 text-[11px] text-ink-300" data-testid="grade-time">{fmtDuration(time)} / {fmtDuration(duration)}</span>
        <IconButton label={t('cg.loop')} onClick={() => setLoop(!loop)} active={loop} pressed={loop} disabled={!duration}><Repeat className="size-4" /></IconButton>
        <IconButton label={t(muted ? 'color.unmute' : 'color.mute')} onClick={() => setMuted(!muted)} disabled={!duration}>
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </IconButton>
        <span className="mx-1 h-5 w-px bg-ink-700" aria-hidden="true" />
        <Choice value={view.mode} options={modes} label={t('cg.compare')} testId="grade-compare" onChange={(mode) => onView({ ...view, mode })} />
        <select aria-label={t('cg.zoom')} data-testid="grade-zoom" value={nearestZoom} onChange={(e) => {
          const zoom = Number(e.target.value);
          if (zoom >= 0) onView({ ...view, zoom, panX: zoom ? view.panX : 0, panY: zoom ? view.panY : 0 });
        }} className="min-h-7 rounded-md border border-ink-700 bg-ink-950 px-2 py-1 text-xs text-ink-100 hover:border-ink-600 focus:border-accent-400">
          {nearestZoom < 0 && <option value={-1}>{`${Math.round(view.zoom * 100)}%`}</option>}
          {ZOOMS.map((z) => <option key={z} value={z}>{zoomLabel(z)}</option>)}
        </select>
        <select aria-label={t('cg.previewQuality')} title={t('cg.previewQualityHint')} value={props.quality} data-testid="grade-quality"
          onChange={e => props.onQuality(qualityFromOption(e.target.value))}
          className="min-h-7 rounded-md border border-ink-700 bg-ink-950 px-2 py-1 text-xs text-ink-100 hover:border-ink-600 focus:border-accent-400">
          {PREVIEW_QUALITIES.map(q => <option key={q} value={q}>{q === 'source' ? t('cg.qualitySource') : t('cg.previewPixels', { n: q })}</option>)}
        </select>
        <IconButton label={t('cg.snapshot')} onClick={props.onSnapshot} disabled={!videoSize.w} testId="grade-snapshot"><Camera className="size-4" /></IconButton>
        <IconButton label={t(expanded ? 'color.exitFullscreen' : 'color.fullscreen')} onClick={() => void toggleFullscreen()} testId="grade-fullscreen">
          {expanded ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
        </IconButton>
      </div>
    </div>
  );
}
