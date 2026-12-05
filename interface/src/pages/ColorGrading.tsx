/**
 * Colour grading workspace (route "auto-color"). Toolbar, sidebar (media,
 * stages, looks, libraries, stills, shot match), viewer, inspector and a
 * bottom panel with wheels, curves and scopes. One GradeConfig drives the
 * preview and the export; see docs/ADVANCED_COLOR_GRADING_HANDOFF.md.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Download, FileJson, FileUp, Film, Keyboard, PanelBottom, PanelLeft, PanelRight, Redo2, RotateCcw, Settings2, SplitSquareHorizontal, Undo2, Upload,
} from 'lucide-react';
import type { MessageKey } from '../i18n/en';
import { BottomPanel, type BottomTab } from '../components/grading/BottomPanel';
import { ViewerBridge } from '../components/grading/bridge';
import { AutoPanel, pendingGrade, useAutoState } from '../components/grading/AutoPanel';
import { Choice, IconButton } from '../components/grading/controls';
import { ExportPanel } from '../components/grading/ExportPanel';
import {
  BalancePanel, CurvesPanel, InputPanel, LookPanel, OutputPanel, PrimaryPanel, SecondaryPanel, TexturePanel, type InspectorProps, type PickTarget,
} from '../components/grading/Inspector';
import { DEFAULT_WORKSPACE, PREVIEW_QUALITIES, qualityFromOption, Splitter, useWorkspacePrefs } from '../components/grading/layout';
import { clipKey, useGradeSession } from '../components/grading/session';
import { Sidebar, type PanelId, type Still } from '../components/grading/Sidebar';
import { useScopeFrames } from '../components/grading/Scopes';
import { useLibrary } from '../components/grading/useLibrary';
import { Viewer } from '../components/grading/Viewer';
import { VIDEO_ACCEPT } from '../components/media';
import { Button, Callout, cx, Progress } from '../components/ui';
import { buildMatch, measureFrames, neutralizingBalance, type ColorStats, type FrameSample } from '../lib/grading/analysis';
import { newId, neutralGrade, sameGrade, STAGES } from '../lib/grading/config';
import { cachedLut } from '../lib/grading/library';
import { gradeToCube, GradeFileError, parseGradeFile, serializeGradeFile } from '../lib/grading/files';
import { captureFrames, imageFrame } from '../lib/grading/frames';
import type { ViewState } from '../lib/grading/gl-renderer';
import { histogram } from '../lib/grading/scopes';
import { resolveInput } from '../lib/grading/pipeline';
import { balanceFromSample, qualifierFromSample, stageFunction } from '../lib/grading/probe';
import { makePreviewProxy, proxySize } from '../lib/grading/proxy';
import { browserDecode, sourceColorFromInfo } from '../lib/grading/source';
import { normalizeConfig } from '../lib/jobs';
import { isEncodingMode } from '../lib/presets';
import { primaryVideo } from '../lib/mp4/inspect';
import { createUrl, downloadBlob, revokeUrl } from '../lib/urls';
import { navigate } from '../router';
import { errorMessage, useApp } from '../state/app';

/** Stills and the preview proxy live for the tab, like the grade session. */
let storedStills: Still[] = [];
let storedProxy: { longSide: number; url: string; clip: string; matrix: 'bt709' | 'bt601' | 'bt2020'; fullRange: boolean } | null = null;

const PANELS: PanelId[] = [...STAGES, 'auto', 'export'];
const safeName = (name: string) => name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'grade';

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') return !['checkbox', 'radio', 'button'].includes((el as HTMLInputElement).type);
  const role = el.getAttribute('role');
  return role === 'slider' || role === 'application' || role === 'separator';
}

export function ColorGradingPage() {
  const { t, file, fileUrl, setFile, inspection, inspecting, inspectError, prefs: appPrefs, updatePrefs } = useApp();
  const info = inspection?.info ?? null;
  const api = useGradeSession(t('cg.untitled'));
  const lib = useLibrary();
  const [ws, setWs] = useWorkspacePrefs();
  const bridge = useMemo(() => new ViewerBridge(), []);
  const [panel, setPanel] = useState<PanelId>('primary');
  const [bottomTab, setBottomTab] = useState<BottomTab>('wheels');
  const [view, setView] = useState<ViewState>({ mode: 'graded', split: 0.5, zoom: 0, panX: 0, panY: 0 });
  const lastMode = useRef<ViewState['mode']>('split');
  const [picking, setPicking] = useState<PickTarget | null>(null);
  const [notice, setNotice] = useState('');
  const [message, setMessage] = useState('');
  const [stills, setStills] = useState<Still[]>(storedStills);
  const [proxy, setProxy] = useState(storedProxy);
  const [proxyJob, setProxyJob] = useState<{ controller: AbortController; progress: number } | null>(null);
  const [proxyError, setProxyError] = useState('');
  const [decodeError, setDecodeError] = useState(false);
  const [matchBusy, setMatchBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);
  const gradeInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => { storedStills = stills; }, [stills]);
  useEffect(() => { storedProxy = proxy; }, [proxy]);

  const track = info ? primaryVideo(info) : undefined;
  const video = track?.video;
  const fps = video ? video.fps.timing || video.fps.average || 30 : 30;
  const source = useMemo(() => sourceColorFromInfo(info), [info]);
  const grade = api.grade;
  const resolved = useMemo(() => resolveInput(grade.input, source), [grade.input, source]);
  const hdrSource = resolved.detected.transfer === 'pq' || resolved.detected.transfer === 'hlg';
  const clip = clipKey(file);
  const activeProxy = proxy && proxy.clip === clip ? proxy : null;
  const proxyDimensions = video && proxySize(video.displayWidth, video.displayHeight, ws.quality === 'source' ? Infinity : ws.quality);
  const proxyLongSide = proxyDimensions ? Math.max(proxyDimensions.width, proxyDimensions.height) : 0;
  const previewUrl = activeProxy?.url ?? fileUrl;
  const decoded = useMemo(() => (activeProxy ? { matrix: activeProxy.matrix, fullRange: activeProxy.fullRange } : browserDecode(source, ws.decode)),
    [activeProxy, source, ws.decode]);
  const [auto, setAuto] = useAutoState(hdrSource);
  const displayGrade = useMemo(() => pendingGrade(grade, auto) ?? grade, [grade, auto]);
  const lutFn = useCallback((id: string) => api.luts[id] ?? cachedLut(id), [api.luts]);

  // A different clip: drop the old proxy and per-clip analysis.
  useEffect(() => {
    setDecodeError(false);
    setProxyError('');
    setAuto((s) => ({ ...s, suggestion: null }));
    if (proxy && proxy.clip !== clip) {
      revokeUrl(proxy.url);
      setProxy(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip]);
  const proxyController = proxyJob?.controller;
  useEffect(() => () => proxyController?.abort(), [proxyController, clip, proxyLongSide]);

  const selectFile = (f: File) => {
    setPicking(null);
    setMessage('');
    setFile(f);
  };

  // ---- preview proxy -------------------------------------------------------
  const makeProxy = async () => {
    if (!file || !video || !info) return;
    const controller = new AbortController();
    setProxyJob({ controller, progress: 0 });
    setProxyError('');
    try {
      const blob = await makePreviewProxy(file, { width: video.displayWidth, height: video.displayHeight, matrix: resolved.matrix, fullRange: resolved.fullRange, durationSec: info.durationSec },
        { longSide: proxyLongSide, signal: controller.signal, onProgress: (progress) => setProxyJob((j) => j?.controller === controller && !controller.signal.aborted ? { ...j, progress } : j) });
      controller.signal.throwIfAborted();
      if (proxy) revokeUrl(proxy.url);
      setProxy({ longSide: proxyLongSide, url: createUrl(blob), clip: clip!, matrix: resolved.matrix, fullRange: resolved.fullRange });
      setDecodeError(false);
    } catch (e) {
      if (!controller.signal.aborted) setProxyError(e instanceof Error ? e.message : String(e));
    } finally {
      setProxyJob((j) => j?.controller === controller ? null : j);
    }
  };

  // ---- analysis helpers ----------------------------------------------------
  const clipStats = useCallback(async (stop: 'input' | 'secondary', count: number, signal: AbortSignal, onProgress?: (f: number) => void): Promise<ColorStats> => {
    if (!previewUrl) throw new Error(t('color.pickFirst'));
    const frames = await captureFrames(previewUrl, { count, width: 320, signal, onProgress });
    const fn = stageFunction(grade, resolved, lutFn, decoded, stop);
    return measureFrames(frames, fn);
  }, [previewUrl, grade, resolved, lutFn, decoded, t]);

  const analyse = useCallback(async (signal: AbortSignal, onProgress: (f: number) => void) => {
    const stats = await clipStats('input', 8, signal, onProgress);
    if (stats.pixels === 0) throw new Error(t('enh.autoUnavailable'));
    return { stats, fullRange: resolved.fullRange };
  }, [clipStats, resolved.fullRange, t]);

  const autoBalance = () => {
    const px = bridge.read('original', 320);
    if (!px) { setNotice(t('cg.noFrame')); return; }
    const stats = measureFrames([px], stageFunction(grade, resolved, lutFn, decoded, 'input'));
    if (stats.greyShare < 0.01) { setNotice(t('cg.noNeutral')); return; }
    const bal = neutralizingBalance(stats.greyRgb);
    api.updateStage('balance', bal);
    setNotice(t('cg.balanceSet', { temperature: bal.temperature, tint: bal.tint }));
  };

  const onPick = (u: number, v: number) => {
    const rgb = bridge.sample(u, v, 2);
    if (!rgb || !picking) return;
    if (picking.kind === 'balance') {
      const e = stageFunction(grade, resolved, lutFn, decoded, 'input')(...rgb);
      const bal = balanceFromSample(e);
      if (!bal) setNotice(t('cg.pickUnusable'));
      else {
        api.updateStage('balance', bal);
        setNotice(t('cg.balanceSet', { temperature: bal.temperature, tint: bal.tint }));
      }
    } else {
      const id = picking.id;
      const e = stageFunction(grade, resolved, lutFn, decoded, 'curves')(...rgb);
      api.update((g) => ({ ...g, secondary: { ...g.secondary, items: g.secondary.items.map((s) => (s.id === id ? { ...s, qualifier: { ...s.qualifier, ...qualifierFromSample(e, s.qualifier) } } : s)) } }));
    }
    setPicking(null);
  };

  // ---- shot match ----------------------------------------------------------
  const match = async (reference: FrameSample, name: string) => {
    setMatchBusy(true);
    setMessage(t('cg.matching'));
    try {
      const controller = new AbortController();
      const src = await clipStats('secondary', 6, controller.signal);
      const ref = measureFrames([reference]);
      api.updateStage('look', { match: buildMatch(src, ref, name) });
      setMessage(t('cg.matched', { name }));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setMatchBusy(false);
    }
  };

  // ---- stills, snapshot ----------------------------------------------------
  const grabStill = () => {
    const thumb = bridge.thumbnail(200);
    const px = bridge.read('graded', 256);
    if (!thumb || !px) return;
    setStills((s) => [...s, { id: newId('still'), name: t('cg.stillName', { n: s.length + 1 }), thumb, time: bridge.time, grade: structuredClone(grade), sample: px }].slice(-12));
  };
  const snapshot = async () => {
    const blob = await bridge.snapshot('graded');
    if (blob) downloadBlob(blob, `${safeName(api.session.name)}-${bridge.time.toFixed(2)}s.png`);
  };

  // ---- grade files ---------------------------------------------------------
  const exportGradeFile = () => {
    const text = serializeGradeFile(api.session.name, grade, lutFn);
    downloadBlob(new Blob([text], { type: 'application/json' }), `${safeName(api.session.name)}.framelab-grade.json`);
  };
  const importGradeFile = async (f: File) => {
    try {
      const parsed = parseGradeFile(await f.text());
      await lib.storeLuts(parsed.luts);
      api.update(parsed.grade, null);
      api.rename(parsed.name);
      setMessage(t('cg.gradeImported', { name: parsed.name }));
    } catch (e) {
      setMessage(e instanceof GradeFileError ? e.message : t('cg.gradeImportFailed'));
    }
  };
  const exportCube = () => {
    const { text, omitted } = gradeToCube(grade, { input: resolved, luts: lutFn }, grade.lutSize, api.session.name);
    downloadBlob(new Blob([text], { type: 'text/plain' }), `${safeName(api.session.name)}.cube`);
    setMessage(omitted.length ? t('cg.cubeOmitted', { parts: omitted.map((o) => t(`cg.omit.${o}` as MessageKey)).join(', ') }) : t('cg.cubeSaved'));
  };

  const openOptimizer = () => {
    const previous = normalizeConfig(appPrefs.lastConfig);
    updatePrefs({ lastConfig: {
      ...previous,
      mode: isEncodingMode(previous.mode) ? previous.mode : 'export',
      export: { ...previous.export, filters: { ...previous.export.filters, grade } },
    } });
    navigate('optimizer');
  };

  // ---- keyboard shortcuts --------------------------------------------------
  const toggleBefore = useCallback(() => {
    setView((v) => {
      if (v.mode === 'original') return { ...v, mode: lastMode.current === 'original' ? 'graded' : lastMode.current };
      lastMode.current = v.mode;
      return { ...v, mode: 'original' };
    });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !isTyping(e.target)) {
        e.preventDefault();
        if (e.shiftKey) api.redo(); else api.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y' && !isTyping(e.target)) { e.preventDefault(); api.redo(); return; }
      if (mod || e.altKey || isTyping(e.target)) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A') { e.preventDefault(); bridge.transport?.toggle(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (e.shiftKey) bridge.transport?.seekBy(-1); else bridge.transport?.step(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (e.shiftKey) bridge.transport?.seekBy(1); else bridge.transport?.step(1); }
      else if (e.key === 'b' || e.key === 'B') toggleBefore();
      else if (e.key === 'c' || e.key === 'C') setView((v) => ({ ...v, mode: ({ graded: 'split', split: 'side', side: 'original', original: 'graded' } as const)[v.mode] }));
      else if (e.key === '0') setView((v) => ({ ...v, zoom: 0, panX: 0, panY: 0 }));
      else if (e.key === '1') setView((v) => ({ ...v, zoom: 1 }));
      else if (e.key === 'Escape' && picking) setPicking(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [api, bridge, toggleBefore, picking]);

  // ---- render --------------------------------------------------------------
  const { frames: curveFrames } = useScopeFrames(bridge, ws.inspector && panel === 'curves', ['graded'], 250);
  const hist = useMemo(() => (curveFrames.graded ? histogram(curveFrames.graded) : null), [curveFrames.graded]);
  const inspectorProps: InspectorProps = {
    api, resolved, library: lib.luts.map((l) => ({ id: l.id, name: l.name })), picking, onPick: setPicking, onAutoBalance: autoBalance,
    onOpenBottom: (tab) => { setWs({ bottom: true }); setBottomTab(tab); }, histogram: hist, notice,
  };
  const needsProxy = !!file && (decodeError || (hdrSource && !activeProxy) || (activeProxy && activeProxy.longSide < proxyLongSide));
  const viewerNotice = !file ? (
    <button type="button" data-testid="grade-empty" onClick={() => fileInput.current?.click()}
      className={cx('absolute inset-1 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-3 text-center focus-visible:outline-accent-300',
        draggingFile ? 'border-accent-300 bg-accent-400/20' : 'border-ink-600 bg-ink-900 hover:border-accent-400/70')}>
      <Upload className="size-8 text-accent-300" aria-hidden="true" />
      <span className="text-sm font-medium text-ink-100">{t('cg.emptyTitle')}</span>
      <span className="hint">{t('cg.emptyBody')}</span>
    </button>
  ) : needsProxy ? (
    <div className="max-w-md rounded-xl border border-ink-700 bg-ink-900/95 p-4 text-sm" data-testid="grade-proxy-notice">
      <p className="text-ink-100">{t(decodeError ? 'cg.proxyDecode' : 'cg.proxyHdr')}</p>
      <p className="hint mt-1">{t('cg.proxyBody')}</p>
      {proxyJob ? <div className="mt-3 grid gap-1" role="status"><span className="hint">{t('cg.proxyMaking')}</span><Progress value={proxyJob.progress} />
        <Button variant="ghost" className="justify-self-start" onClick={() => proxyJob.controller.abort()}>{t('act.cancel')}</Button></div>
        : <Button variant="primary" className="mt-3" onClick={() => void makeProxy()} data-testid="grade-make-proxy">{t('cg.proxyMake')}</Button>}
      {proxyError && <p role="alert" className="error-message mt-2 text-xs text-red-300">{proxyError}</p>}
    </div>
  ) : null;

  const panelLabel = (p: PanelId) => t((p === 'auto' ? 'cg.auto.tab' : p === 'export' ? 'cg.export.tab' : `cg.stage.${p}`) as MessageKey);
  const panelBody = (() => {
    switch (panel) {
      case 'input': return <InputPanel {...inspectorProps} />;
      case 'balance': return <BalancePanel {...inspectorProps} />;
      case 'primary': return <PrimaryPanel {...inspectorProps} />;
      case 'curves': return <CurvesPanel {...inspectorProps} />;
      case 'secondary': return <SecondaryPanel {...inspectorProps} />;
      case 'look': return <LookPanel {...inspectorProps} />;
      case 'texture': return <TexturePanel {...inspectorProps} />;
      case 'output': return <OutputPanel {...inspectorProps} />;
      case 'auto': return <AutoPanel api={api} state={auto} setState={setAuto} analyse={analyse} disabled={file ? '' : t('color.pickFirst')} />;
      case 'export': return <ExportPanel api={api} file={file} info={info} engine={ws.exportEngine}
        onEngineChange={(exportEngine) => setWs({ exportEngine })} decodeAssumption={ws.decode} onOpenOptimizer={openOptimizer} />;
    }
  })();
  const neutral = sameGrade(grade, neutralGrade());

  return (
    <div className="-mx-4 -my-4 sm:-mx-6 lg:-mx-7 lg:-my-6" data-testid="color-grading"
      onDragOver={(e) => {
        if (!file && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDraggingFile(true); }
      }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDraggingFile(false); }}
      onDrop={(e) => {
        setDraggingFile(false);
        if (file || e.defaultPrevented || !e.dataTransfer.files.length) return;
        e.preventDefault();
        selectFile(e.dataTransfer.files[0]);
      }}>
      <h1 className="sr-only">{t('nav.auto-color')}</h1>
      <div className="flex flex-col bg-ink-900 lg:h-dvh lg:min-h-[36rem]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-ink-800 bg-ink-900 px-3 py-2" role="toolbar" aria-label={t('cg.toolbar')} data-testid="grade-toolbar">
          <input ref={fileInput} type="file" accept={VIDEO_ACCEPT} className="hidden" data-testid="grade-import-input"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) selectFile(f); }} />
          <div className="flex min-w-0 items-center gap-1.5">
            <IconButton label={t('cg.import')} onClick={() => fileInput.current?.click()} testId="grade-import"><Upload className="size-4" /></IconButton>
            <input value={api.session.name} onChange={(e) => api.rename(e.target.value)} aria-label={t('cg.projectName')} maxLength={80} data-testid="grade-project-name"
              className="min-h-8 w-32 min-w-0 rounded-md border border-ink-700 bg-ink-950 px-2.5 text-sm font-medium text-ink-100 hover:border-ink-600 focus:border-accent-400 sm:w-44" />
          </div>
          <div className="flex items-center gap-0.5 border-l border-ink-800 pl-2">
            <IconButton label={t('cg.undo')} onClick={api.undo} disabled={!api.canUndo} testId="grade-undo"><Undo2 className="size-4" /></IconButton>
            <IconButton label={t('cg.redo')} onClick={api.redo} disabled={!api.canRedo} testId="grade-redo"><Redo2 className="size-4" /></IconButton>
            <IconButton label={t('cg.resetAll')} onClick={() => { if (window.confirm(t('cg.resetAllConfirm'))) api.resetAll(); }} disabled={neutral} testId="grade-reset"><RotateCcw className="size-4" /></IconButton>
          </div>
          <div className="flex items-center gap-0.5 border-l border-ink-800 pl-2">
            <input ref={gradeInput} type="file" accept=".json,application/json" className="hidden" data-testid="grade-file-input"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importGradeFile(f); }} />
            <IconButton label={t('cg.gradeImport')} onClick={() => gradeInput.current?.click()} testId="grade-file-import"><FileUp className="size-4" /></IconButton>
            <IconButton label={t('cg.gradeExport')} onClick={exportGradeFile} testId="grade-file-export"><FileJson className="size-4" /></IconButton>
            <IconButton label={t('cg.cubeExport')} onClick={exportCube} testId="grade-cube-export"><Download className="size-4" /></IconButton>
          </div>
          <div className="flex items-center border-l border-ink-800 pl-2">
            <IconButton label={t('cg.beforeAfter')} onClick={toggleBefore} active={view.mode === 'original'} pressed={view.mode === 'original'} testId="grade-before-after">
              <SplitSquareHorizontal className="size-4" />
            </IconButton>
          </div>
          <div className="ml-auto flex min-w-0 items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-lg border border-ink-800 bg-ink-950/60 p-0.5">
              <IconButton label={t('cg.toggleSidebar')} onClick={() => setWs({ sidebar: !ws.sidebar })} active={ws.sidebar} pressed={ws.sidebar} className="!size-7"><PanelLeft className="size-3.5" /></IconButton>
              <IconButton label={t('cg.toggleBottom')} onClick={() => setWs({ bottom: !ws.bottom })} active={ws.bottom} pressed={ws.bottom} className="!size-7"><PanelBottom className="size-3.5" /></IconButton>
              <IconButton label={t('cg.toggleInspector')} onClick={() => setWs({ inspector: !ws.inspector })} active={ws.inspector} pressed={ws.inspector} className="!size-7"><PanelRight className="size-3.5" /></IconButton>
            </div>
            <div className="relative">
              <IconButton label={t('cg.settings')} onClick={() => setSettingsOpen(!settingsOpen)} active={settingsOpen} pressed={settingsOpen} testId="grade-settings">
                <Settings2 className="size-4" />
              </IconButton>
              {settingsOpen && <div className="fixed inset-x-3 top-28 z-30 grid max-h-[65dvh] gap-3 overflow-y-auto rounded-xl border border-ink-700 bg-ink-900 p-3.5 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-9 sm:w-72" role="dialog" aria-label={t('cg.settings')}
                data-testid="grade-settings-panel" onKeyDown={(e) => { if (e.key === 'Escape') setSettingsOpen(false); }}>
                <div className="grid gap-1"><span className="label">{t('cg.previewQuality')}</span>
                  <Choice value={String(ws.quality)} label={t('cg.previewQuality')} testId="setting-quality" onChange={(q) => setWs({ quality: qualityFromOption(q) })}
                    options={PREVIEW_QUALITIES.map(q => ({ value: String(q), label: q === 'source' ? t('cg.qualitySource') : t('cg.qualityPixels', { n: q }) }))} />
                  <span className="hint">{t('cg.previewQualityHint')}</span></div>
                <div className="grid gap-1"><span className="label">{t('cg.scopeRefresh')}</span>
                  <Choice value={String(ws.scopeInterval) as '120'} label={t('cg.scopeRefresh')} onChange={(v) => setWs({ scopeInterval: Number(v) as 120 })}
                    options={[{ value: '60', label: t('cg.refreshFast') }, { value: '120', label: t('cg.refreshNormal') }, { value: '250', label: t('cg.refreshSlow') }] as { value: '120'; label: string }[]} />
                </div>
                <div className="grid gap-1"><span className="label">{t('cg.decodeAssumption')}</span>
                  <Choice value={ws.decode} label={t('cg.decodeAssumption')} onChange={(decode) => setWs({ decode })} testId="setting-decode"
                    options={[{ value: 'auto', label: t('cg.auto') }, { value: 'bt709', label: 'BT.709' }, { value: 'bt601', label: 'BT.601' }]} />
                  <span className="hint">{t('cg.decodeAssumptionHint')}</span></div>
                <Button variant="ghost" className="justify-self-start !px-2 !py-1 !text-xs" onClick={() => setWs({ ...DEFAULT_WORKSPACE })}>{t('cg.resetLayout')}</Button>
                <details className="text-xs text-ink-300">
                  <summary className="flex cursor-pointer items-center gap-1.5"><Keyboard className="size-3.5" />{t('cg.shortcuts')}</summary>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1" data-testid="grade-shortcuts">
                    {(['space', 'arrows', 'shiftArrows', 'undo', 'redo', 'before', 'compare', 'zoom', 'escape', 'wheel', 'curve'] as const).map((k) => (
                      <div key={k} className="contents"><dt className="mono text-ink-100">{t(`cg.key.${k}` as MessageKey)}</dt><dd>{t(`cg.keyHelp.${k}` as MessageKey)}</dd></div>
                    ))}
                  </dl>
                </details>
              </div>}
            </div>
            <Button variant="primary" className="!min-h-8 !px-3 !py-1 !text-xs" icon={<Film className="size-3.5" />} onClick={() => { setWs({ inspector: true }); setPanel('export'); }}
              data-testid="grade-export-open">{t('cg.export.tab')}</Button>
          </div>
        </div>
        {inspectError && <div className="px-3 pt-2"><Callout tone="red">{errorMessage(t, inspectError)}</Callout></div>}
        {message && <p role="status" className="border-b border-ink-700/60 px-3 py-1.5 text-xs text-ink-300" data-testid="grade-message">{message}</p>}

        <div className="grading-workspace min-h-0 min-w-0 flex-1" style={{
          '--media-width': ws.sidebar ? `${ws.sidebarW}px` : '0px',
          '--inspector-width': ws.inspector ? `${ws.inspectorW}px` : '0px',
          '--bottom-height': ws.bottom ? `${ws.bottomH}px` : '0px',
        } as CSSProperties}>
          <div className="h-[54svh] min-h-64 min-w-0 lg:col-start-3 lg:row-start-1 lg:h-auto lg:min-h-0">
            <Viewer src={previewUrl} source={source} decoded={decoded} fps={fps} grade={displayGrade} luts={api.luts} bypass={api.bypass} maskPreview={api.maskPreview}
              view={view} onView={setView} quality={ws.quality} onQuality={quality => setWs({ quality })} bridge={bridge} picking={!!picking} onPick={onPick}
              onDecodeError={() => setDecodeError(true)} onSnapshot={() => void snapshot()} notice={viewerNotice} />
          </div>
          {ws.inspector && <>
            <Splitter label={t('cg.resizeInspector')} value={ws.inspectorW} min={270} max={520} direction="x" invert onChange={(inspectorW) => setWs({ inspectorW })}
              className="lg:col-start-4 lg:row-span-3 lg:row-start-1" testId="split-inspector" />
            <aside className="flex min-h-0 min-w-0 flex-col border-ink-800 bg-ink-900 lg:col-start-5 lg:row-span-3 lg:row-start-1 lg:border-l"
              aria-label={t('cg.inspector')} data-testid="grade-inspector">
              <div className="grid auto-rows-fr grid-cols-2 gap-1 border-b border-ink-800 bg-ink-950/50 p-2 sm:grid-cols-3" role="tablist" aria-label={t('cg.inspector')}>
                {PANELS.map((p, index) => (
                  <button key={p} type="button" id={`grade-tab-${p}`} role="tab" aria-selected={panel === p} aria-controls="grade-inspector-panel"
                    tabIndex={panel === p ? 0 : -1} onClick={() => setPanel(p)} data-testid={`panel-tab-${p}`}
                    onKeyDown={(event) => {
                      const next = { ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - 3, ArrowDown: index + 3, Home: 0, End: PANELS.length - 1 }[event.key];
                      if (next === undefined) return;
                      event.preventDefault();
                      const selected = PANELS[(next + PANELS.length) % PANELS.length];
                      setPanel(selected);
                      document.getElementById(`grade-tab-${selected}`)?.focus();
                    }}
                    className={cx('flex min-h-10 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md border px-1 py-1 text-center text-[11px] leading-tight motion-safe:transition-colors', panel === p
                      ? 'border-accent-400/50 bg-accent-400/12 font-semibold text-accent-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                      : 'border-ink-800/80 bg-ink-900/70 text-ink-300 hover:border-ink-700 hover:bg-ink-800 hover:text-ink-100',
                      p === 'auto' && panel !== p && 'text-sky-300')}>
                    <span className="max-w-full text-balance wrap-break-word">{panelLabel(p)}</span>
                    {p !== 'auto' && p !== 'export' && grade[p].enabled === false && <span className="shrink-0 rounded bg-amber-400/15 px-1 text-[9px] font-medium text-amber-300">{t('cg.off')}</span>}
                    {p === 'auto' && auto.suggestion && <span className="inline-block size-1.5 shrink-0 rounded-full bg-sky-400" aria-label={t('cg.auto.pending')} />}
                  </button>
                ))}
              </div>
              <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto" id="grade-inspector-panel" role="tabpanel" aria-labelledby={`grade-tab-${panel}`}>
                {panelBody}
              </div>
            </aside>
          </>}
          {ws.bottom && <>
            <Splitter label={t('cg.resizeBottom')} value={ws.bottomH} min={180} max={640} direction="y" invert onChange={(bottomH) => setWs({ bottomH })}
              className="lg:col-start-3 lg:row-start-2" testId="split-bottom" />
            <div className="min-h-0 min-w-0 border-t border-ink-800 bg-ink-900 lg:col-start-3 lg:row-start-3 lg:border-t-0">
              <BottomPanel api={api} bridge={bridge} tab={bottomTab} onTab={setBottomTab} slots={ws.scopes} onSlots={(scopes) => setWs({ scopes })}
                interval={ws.scopeInterval} active={ws.bottom} />
            </div>
          </>}
          {ws.sidebar && <>
            <aside className="scrollbar-thin min-h-0 min-w-0 overflow-y-auto border-t border-ink-800 bg-ink-900 lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:border-r lg:border-t-0"
              aria-label={t('cg.sidebar')}>
              <Sidebar api={api} lib={lib} file={file} info={info} inspecting={inspecting} inspectError="" resolved={resolved} onFile={selectFile}
                panel={panel} onPanel={(p) => { setPanel(p); setWs({ inspector: true }); }} stills={stills} onGrabStill={grabStill}
                onDeleteStill={(id) => setStills((s) => s.filter((x) => x.id !== id))}
                onMatchImage={(f) => void imageFrame(f, 256).then((ref) => match(ref, f.name), () => setMessage(t('cg.imageUnreadable')))}
                onMatchStill={(s) => void match(s.sample, s.name)} matchBusy={matchBusy} message="" canGrab={!!file} />
            </aside>
            <Splitter label={t('cg.resizeSidebar')} value={ws.sidebarW} min={200} max={420} direction="x" onChange={(sidebarW) => setWs({ sidebarW })}
              className="lg:col-start-2 lg:row-span-3 lg:row-start-1" testId="split-sidebar" />
          </>}
        </div>
      </div>
    </div>
  );
}

export default ColorGradingPage;
