/** Per-stage controls of the grading inspector. Every control edits the shared GradeConfig. */
import { useState, type ReactNode } from 'react';
import { CircleDot, Pipette, Plus, Trash2, Wand2 } from 'lucide-react';
import type { MessageKey } from '../../i18n/en';
import {
  BANDS, BAND_HUES, MAX_SECONDARIES, newId, newSecondary, neutralAdjust, neutralQualifier, neutralWindow, sameGrade, PRIMARIES_CHOICES, RANGES, stageChanged, TONE_MAPS, TRANSFER_CHOICES,
  type CurveId, type GradeConfig, type Range, type Secondary, type StageId, type WindowShape,
} from '../../lib/grading/config';
import type { ResolvedInput } from '../../lib/grading/pipeline';
import { QUALIFIER_PRESETS } from '../../lib/grading/presets';
import type { HistogramData } from '../../lib/grading/scopes';
import { useApp } from '../../state/app';
import { Button, cx } from '../ui';
import { CheckRow, Choice, GradeSlider, hueColor, HUE_TRACK, IconButton, Section, SelectRow, StageHeader } from './controls';
import type { CurveKind } from './hue-bands';
import { CurveEditor } from './CurveEditor';
import { HuePicker } from './HuePicker';
import { sectionReset } from './section-reset';
import type { GradeSessionApi } from './session';

export type PickTarget = { kind: 'balance' } | { kind: 'qualifier'; id: string };

export interface InspectorProps {
  api: GradeSessionApi;
  resolved: ResolvedInput;
  library: { id: string; name: string }[];
  picking: PickTarget | null;
  onPick: (target: PickTarget | null) => void;
  onAutoBalance: () => void;
  onOpenBottom: (tab: 'wheels' | 'curves' | 'hue') => void;
  histogram: HistogramData | null;
  notice: string;
}

export const TRANSFER_NAMES: Record<string, string> = {
  bt1886: 'BT.709 / BT.1886', srgb: 'sRGB', gamma22: 'Gamma 2.2', linear: 'Linear', pq: 'PQ (HDR10)', hlg: 'HLG',
  slog3: 'S-Log3', vlog: 'V-Log', logc3: 'LogC3', applelog: 'Apple Log',
};
export const PRIMARIES_NAMES: Record<string, string> = {
  bt709: 'Rec.709 / sRGB', bt2020: 'Rec.2020', p3d65: 'P3-D65', bt601: 'Rec.601 (SMPTE 170M)', sgamut3: 'S-Gamut3',
  sgamut3cine: 'S-Gamut3.Cine', vgamut: 'V-Gamut', awg3: 'ARRI Wide Gamut 3', appleWide: 'Apple Wide Gamut',
};
const MATRIX_NAMES: Record<string, string> = { bt709: 'BT.709', bt601: 'BT.601', bt2020: 'BT.2020 NCL' };

type NumStage = 'input' | 'balance' | 'primary' | 'look' | 'texture' | 'output';
const rangeOf = (group: string, name: string) => (RANGES as unknown as Record<string, Record<string, Range>>)[group][name];

/** Builds slider elements bound to a stage's numeric fields. */
function useNumber(api: GradeSessionApi) {
  const { t } = useApp();
  return (stage: NumStage, name: string, opts: { track?: string; label?: string; hint?: ReactNode } = {}) => {
    const value = (api.grade[stage] as unknown as Record<string, number>)[name];
    return (
      <GradeSlider key={name} label={opts.label ?? t(`cg.f.${name}` as MessageKey)} value={value} range={rangeOf(stage, name)} track={opts.track} hint={opts.hint}
        testId={`${stage}-${name}`} onChange={(v) => api.updateStage(stage, { [name]: v } as never, `${stage}.${name}`)} />
    );
  };
}

function useSectionReset<K extends StageId>(api: GradeSessionApi, stage: K) {
  return (...fields: (keyof GradeConfig[K])[]) => {
    const { changed, patch } = sectionReset(api.grade, stage, fields);
    return { changed, onReset: () => api.updateStage(stage, patch, null) };
  };
}

function Header({ api, stage }: { api: GradeSessionApi; stage: StageId }) {
  const { t } = useApp();
  const title = t(`cg.stage.${stage}` as MessageKey);
  return (
    <StageHeader title={title} testId={`stage-${stage}`} enabled={api.grade[stage].enabled} changed={stageChanged(api.grade, stage)}
      onEnabled={(enabled) => api.updateStage(stage, { enabled } as never)}
      bypassed={!!api.bypass[stage]} onBypass={(b) => api.setBypass((prev) => ({ ...prev, [stage]: b }))}
      onReset={() => api.resetStage(stage)} />
  );
}

function LutPicker({ label, value, library, onChange, testId }: {
  label: string; value: { id: string; name: string; mix: number } | null; library: { id: string; name: string }[];
  onChange: (v: { id: string; name: string; mix: number } | null, key?: string) => void; testId: string;
}) {
  const { t } = useApp();
  const options = [{ value: '', label: t('cg.none') }, ...library.map((l) => ({ value: l.id, label: l.name }))];
  if (value && !library.some((l) => l.id === value.id)) options.push({ value: value.id, label: `${value.name} (${t('cg.lutMissing')})` });
  return (
    <div className="grid gap-2">
      <SelectRow label={label} value={value?.id ?? ''} options={options} testId={testId}
        onChange={(id) => onChange(id ? { id, name: library.find((l) => l.id === id)?.name ?? value?.name ?? id, mix: value?.mix ?? 1 } : null)} />
      {value && <GradeSlider label={t('cg.f.lutMix')} value={value.mix} range={RANGES.look.lutMix} testId={`${testId}-mix`}
        onChange={(mix) => onChange({ ...value, mix }, `${testId}.mix`)} />}
      {!library.length && <p className="hint">{t('cg.lutLibraryEmpty')}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function InputPanel({ api, resolved, library }: InspectorProps) {
  const { t } = useApp();
  const num = useNumber(api);
  const reset = useSectionReset(api, 'input');
  const g = api.grade.input;
  const set = (patch: Partial<GradeConfig['input']>, key?: string) => api.updateStage('input', patch, key ?? null);
  const det = resolved.detected;
  const auto = (name: string | null | undefined) => (name ? t('cg.autoDetected', { value: name }) : t('cg.autoNone'));
  const hdr = resolved.transfer === 'pq' || resolved.transfer === 'hlg';
  const log = ['slog3', 'vlog', 'logc3', 'applelog'].includes(resolved.transfer);
  return (
    <div>
      <Header api={api} stage="input" />
      <Section title={t('cg.sec.colorspace')} testId="input-section-colorspace" {...reset('transfer', 'primaries', 'matrix', 'range')}>
        <p className="hint" data-testid="input-resolved">{t('cg.resolved', {
          transfer: TRANSFER_NAMES[resolved.transfer], primaries: PRIMARIES_NAMES[resolved.primaries], matrix: MATRIX_NAMES[resolved.matrix],
          range: t(resolved.fullRange ? 'cg.rangeFull' : 'cg.rangeLimited'),
        })}</p>
        <SelectRow label={t('cg.f.transfer')} value={g.transfer} testId="input-transfer" onChange={(transfer) => set({ transfer })}
          options={TRANSFER_CHOICES.map((v) => ({ value: v, label: v === 'auto' ? auto(det.transfer && TRANSFER_NAMES[det.transfer]) : TRANSFER_NAMES[v] }))} />
        <SelectRow label={t('cg.f.primaries')} value={g.primaries} testId="input-primaries" onChange={(primaries) => set({ primaries })}
          options={PRIMARIES_CHOICES.map((v) => ({ value: v, label: v === 'auto' ? auto(det.primaries && PRIMARIES_NAMES[det.primaries]) : PRIMARIES_NAMES[v] }))} />
        <SelectRow label={t('cg.f.matrix')} value={g.matrix} testId="input-matrix" onChange={(matrix) => set({ matrix })}
          options={(['auto', 'bt709', 'bt601', 'bt2020'] as const).map((v) => ({ value: v, label: v === 'auto' ? auto(det.matrix && MATRIX_NAMES[det.matrix]) : MATRIX_NAMES[v] }))} />
        <SelectRow label={t('cg.f.range')} value={g.range} testId="input-range" onChange={(range) => set({ range })}
          options={[
            { value: 'auto', label: auto(det.fullRange === null ? null : t(det.fullRange ? 'cg.rangeFull' : 'cg.rangeLimited')) },
            { value: 'tv', label: t('cg.rangeLimited') }, { value: 'pc', label: t('cg.rangeFull') },
          ]} />
        <p className="hint">{t('cg.logHint')}</p>
      </Section>
      {(hdr || log) && <Section title={t(hdr ? 'cg.sec.hdr' : 'cg.sec.log')} testId="input-section-hdr" {...reset('toneMap', 'sdrWhite', 'sourcePeak', 'logPeak', 'gamutMap')}>
        <SelectRow label={t('cg.f.toneMap')} value={g.toneMap} testId="input-tonemap" onChange={(toneMap) => set({ toneMap })}
          options={TONE_MAPS.map((v) => ({ value: v, label: t(`cg.toneMap.${v}` as MessageKey) }))} />
        {num('input', 'sdrWhite')}
        {hdr && num('input', 'sourcePeak', { hint: t('cg.sourcePeakHint', { peak: Math.round(resolved.sourcePeak) }) })}
        {log && num('input', 'logPeak')}
        <SelectRow label={t('cg.f.gamutMap')} value={g.gamutMap} testId="input-gamutmap" onChange={(gamutMap) => set({ gamutMap })}
          options={[{ value: 'compress', label: t('cg.gamutCompress') }, { value: 'clip', label: t('cg.gamutClip') }]} />
      </Section>}
      <Section title={t('cg.sec.inputLut')} testId="input-section-lut" {...reset('lut')} defaultOpen={!!g.lut}>
        <LutPicker label={t('cg.f.lut')} value={g.lut} library={library} testId="input-lut" onChange={(lut, key) => set({ lut }, key)} />
        <p className="hint">{t('cg.inputLutHint')}</p>
      </Section>
    </div>
  );
}

export function BalancePanel({ api, picking, onPick, onAutoBalance, notice }: InspectorProps) {
  const { t } = useApp();
  const num = useNumber(api);
  const reset = useSectionReset(api, 'balance');
  const active = picking?.kind === 'balance';
  return (
    <div>
      <Header api={api} stage="balance" />
      <Section title={t('cg.sec.whiteBalance')} testId="balance-section-white-balance" {...reset('temperature', 'tint')}>
        <div className="flex flex-wrap gap-2">
          <Button variant={active ? 'primary' : 'secondary'} className="!px-2.5 !py-1.5 !text-xs" icon={<Pipette className="size-3.5" />}
            onClick={() => onPick(active ? null : { kind: 'balance' })} aria-pressed={active} data-testid="balance-pick">
            {t('cg.pickNeutral')}
          </Button>
          <Button variant="secondary" className="!px-2.5 !py-1.5 !text-xs" icon={<Wand2 className="size-3.5" />} onClick={onAutoBalance} data-testid="balance-auto">
            {t('cg.autoBalance')}
          </Button>
        </div>
        {notice && <p className="hint" role="status" data-testid="balance-notice">{notice}</p>}
        {num('balance', 'temperature', { track: 'linear-gradient(90deg, #5d8ee6, #d8d8d8, #f0a64a)' })}
        {num('balance', 'tint', { track: 'linear-gradient(90deg, #4fbf6a, #d8d8d8, #d464c8)' })}
        <p className="hint">{t('cg.balanceHint')}</p>
      </Section>
      <Section title={t('cg.sec.exposure')} testId="balance-section-exposure" {...reset('exposure')}>
        {num('balance', 'exposure')}
        <p className="hint">{t('cg.exposureHint')}</p>
      </Section>
    </div>
  );
}

export function PrimaryPanel({ api, onOpenBottom }: InspectorProps) {
  const { t } = useApp();
  const num = useNumber(api);
  const reset = useSectionReset(api, 'primary');
  const p = api.grade.primary;
  return (
    <div>
      <Header api={api} stage="primary" />
      <Section title={t('cg.sec.tone')} testId="primary-section-tone" {...reset('contrast', 'pivot', 'brightness', 'gamma')}>
        {num('primary', 'contrast')}
        {num('primary', 'pivot')}
        {num('primary', 'brightness')}
        {num('primary', 'gamma')}
        <p className="hint">{t('cg.toneHint')}</p>
      </Section>
      <Section title={t('cg.sec.ranges')} testId="primary-section-ranges" {...reset('highlights', 'shadows', 'whites', 'blacks')}>
        {num('primary', 'highlights')}
        {num('primary', 'shadows')}
        {num('primary', 'whites')}
        {num('primary', 'blacks')}
      </Section>
      <Section title={t('cg.sec.levels')} testId="primary-section-levels" {...reset('blackPoint', 'whitePoint', 'highlightRolloff', 'shadowRolloff')} defaultOpen={p.blackPoint !== 0 || p.whitePoint !== 1 || p.highlightRolloff > 0 || p.shadowRolloff > 0}>
        {num('primary', 'blackPoint')}
        {num('primary', 'whitePoint')}
        {num('primary', 'highlightRolloff')}
        {num('primary', 'shadowRolloff')}
      </Section>
      <Section title={t('cg.sec.color')} testId="primary-section-color" {...reset('saturation', 'vibrance', 'shadowSaturation', 'highlightSaturation')}>
        {num('primary', 'saturation')}
        {num('primary', 'vibrance')}
        {num('primary', 'shadowSaturation')}
        {num('primary', 'highlightSaturation')}
      </Section>
      <Section title={t('cg.sec.wheels')} testId="primary-section-wheels" {...reset('wheels')}>
        <p className="hint">{t('cg.wheelsHint')}</p>
        <Button variant="secondary" className="justify-self-start !px-2.5 !py-1.5 !text-xs" icon={<CircleDot className="size-3.5" />} onClick={() => onOpenBottom('wheels')}
          data-testid="open-wheels">{t('cg.openWheels')}</Button>
      </Section>
    </div>
  );
}

export const CURVE_COLORS: Record<CurveId, string> = {
  master: '#e8eaef', red: '#ff6b6b', green: '#5fe08a', blue: '#6ea2ff', hueHue: '#e8eaef', hueSat: '#e8eaef', hueLum: '#e8eaef', lumSat: '#e8eaef', satSat: '#e8eaef',
};
export const curveKind = (id: CurveId): CurveKind => (['master', 'red', 'green', 'blue'].includes(id) ? 'tone' : id.startsWith('hue') ? 'hue' : 'axis');
export const curveBackground = (id: CurveId) => (curveKind(id) === 'hue' ? HUE_TRACK.replace('90deg', 'to right') : undefined);

export function useCurveProps(api: GradeSessionApi) {
  const { t } = useApp();
  return (id: CurveId, hist: HistogramData | null) => ({
    id, kind: curveKind(id), curve: api.grade.curves[id], label: t(`cg.curve.${id}` as MessageKey), color: CURVE_COLORS[id],
    histogram: hist && curveKind(id) === 'tone' ? hist[id === 'red' ? 'r' : id === 'green' ? 'g' : id === 'blue' ? 'b' : 'y'] : null,
    background: curveBackground(id),
    xLabel: t(id.startsWith('hue') ? 'cg.axisHue' : id === 'lumSat' ? 'cg.axisLum' : id === 'satSat' ? 'cg.axisSat' : 'cg.input'),
    yLabel: t(id === 'hueHue' ? 'cg.axisShift' : curveKind(id) === 'tone' ? 'cg.output' : id === 'hueLum' ? 'cg.axisLumShift' : 'cg.axisSatGain'),
    onChange: (curve: GradeConfig['curves'][CurveId], key: string | null) => api.updateStage('curves', { [id]: curve } as never, key),
  });
}

export function CurvesPanel({ api, histogram, onOpenBottom }: InspectorProps) {
  const { t } = useApp();
  const [current, setCurrent] = useState<CurveId>('master');
  const props = useCurveProps(api);
  const ids: CurveId[] = ['master', 'red', 'green', 'blue', 'hueHue', 'hueSat', 'hueLum', 'lumSat', 'satSat'];
  return (
    <div>
      <Header api={api} stage="curves" />
      <div className="grid gap-3 p-3">
        <div className="flex flex-wrap gap-1" role="tablist" aria-label={t('cg.curveList')}>
          {ids.map((id) => {
            const c = api.grade.curves[id];
            const changed = curveKind(id) === 'tone' ? c.points.some((p) => Math.abs(p.x - p.y) > 1e-6) : c.points.some((p) => p.y !== 0);
            return (
              <button key={id} type="button" role="tab" data-changed={changed || undefined} aria-selected={id === current} onClick={() => setCurrent(id)} data-testid={`curve-tab-${id}`}
                className={cx('rounded px-2 py-1 text-[11px] font-medium', id === current ? 'bg-ink-700 text-accent-300' : 'text-ink-400 hover:bg-ink-800 hover:text-ink-100')}>
                {t(`cg.curve.${id}` as MessageKey)}{changed && <span className="ml-1 inline-block size-1.5 rounded-full bg-accent-400 align-middle" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        {curveKind(current) === 'hue' && <HuePicker api={api} />}
        <CurveEditor key={current} {...props(current, histogram)} />
        <p className="hint">{t(curveKind(current) === 'tone' ? 'cg.toneCurveHint' : curveKind(current) === 'hue' ? 'cg.hueCurveHint' : 'cg.axisCurveHint')}</p>
        <Button variant="ghost" className="justify-self-start !px-2 !py-1 !text-xs" onClick={() => onOpenBottom(curveKind(current) === 'tone' ? 'curves' : 'hue')}>
          {t('cg.openCurves')}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Secondaries
// ---------------------------------------------------------------------------

function SecondaryEditor({ api, s, picking, onPick }: { api: GradeSessionApi; s: Secondary; picking: PickTarget | null; onPick: InspectorProps['onPick'] }) {
  const { t } = useApp();
  const update = (patch: Partial<Secondary>, key: string | null = null) =>
    api.update((g) => ({ ...g, secondary: { ...g.secondary, items: g.secondary.items.map((x) => (x.id === s.id ? { ...x, ...patch } : x)) } }), key);
  const q = s.qualifier, w = s.window, a = s.adjust;
  const qs = (name: keyof typeof RANGES.qualifier, track?: string) => (
    <GradeSlider key={name} label={t(`cg.f.${name}` as MessageKey)} value={q[name]} range={RANGES.qualifier[name]} track={track} testId={`qualifier-${name}`}
      onChange={(v) => update({ qualifier: { ...q, [name]: v } }, `sec.${s.id}.q.${name}`)} />
  );
  const ws = (name: keyof typeof RANGES.window) => (
    <GradeSlider key={name} label={t(`cg.f.window.${name}` as MessageKey)} value={w[name]} range={RANGES.window[name]} testId={`window-${name}`}
      onChange={(v) => update({ window: { ...w, [name]: v } }, `sec.${s.id}.w.${name}`)} />
  );
  const as = (name: keyof typeof RANGES.adjust) => (
    <GradeSlider key={name} label={t(`cg.f.adjust.${name}` as MessageKey)} value={a[name]} range={RANGES.adjust[name]} testId={`adjust-${name}`}
      onChange={(v) => update({ adjust: { ...a, [name]: v } }, `sec.${s.id}.a.${name}`)} />
  );
  const pickActive = picking?.kind === 'qualifier' && picking.id === s.id;
  const previewing = api.maskPreview === s.id;
  const shapes: WindowShape[] = ['none', 'rectangle', 'ellipse', 'linear', 'radial'];
  return (
    <div data-testid={`secondary-${s.id}`}>
      <Section title={t('cg.sec.qualifier')} testId="secondary-section-qualifier" changed={!sameGrade(s.qualifier, neutralQualifier())} onReset={() => update({ qualifier: neutralQualifier() })}>
        <div className="flex flex-wrap gap-1.5">
          <Button variant={pickActive ? 'primary' : 'secondary'} className="!px-2 !py-1 !text-xs" icon={<Pipette className="size-3.5" />} aria-pressed={pickActive}
            onClick={() => onPick(pickActive ? null : { kind: 'qualifier', id: s.id })} data-testid="qualifier-pick">{t('cg.pickColor')}</Button>
          <Button variant={previewing ? 'primary' : 'secondary'} className="!px-2 !py-1 !text-xs" aria-pressed={previewing}
            onClick={() => api.setMaskPreview(previewing ? null : s.id)} data-testid="qualifier-mask">{t('cg.showMask')}</Button>
        </div>
        <div className="flex flex-wrap gap-1" aria-label={t('cg.qualifierPresets')} role="group">
          {QUALIFIER_PRESETS.map((p) => (
            <button key={p.id} type="button" data-testid={`qualifier-preset-${p.id}`}
              className="rounded border border-ink-700 px-2 py-0.5 text-[11px] text-ink-300 hover:border-accent-500/50 hover:text-ink-100"
              onClick={() => update({ qualifier: { ...q, ...p.qualifier } })}>{t(`cg.qp.${p.id}` as MessageKey)}</button>
          ))}
        </div>
        <CheckRow checked={q.useHue} label={t('cg.useHue')} testId="qualifier-useHue" onChange={(useHue) => update({ qualifier: { ...q, useHue } })} />
        {q.useHue && <>
          {qs('hueCenter', HUE_TRACK)}
          {qs('hueWidth')}
          {qs('hueSoft')}
        </>}
        <CheckRow checked={q.useSat} label={t('cg.useSat')} testId="qualifier-useSat" onChange={(useSat) => update({ qualifier: { ...q, useSat } })} />
        {q.useSat && <>{qs('satLow')}{qs('satHigh')}{qs('satSoft')}</>}
        <CheckRow checked={q.useLum} label={t('cg.useLum')} testId="qualifier-useLum" onChange={(useLum) => update({ qualifier: { ...q, useLum } })} />
        {q.useLum && <>{qs('lumLow')}{qs('lumHigh')}{qs('lumSoft')}</>}
        <CheckRow checked={q.invert} label={t('cg.invertQualifier')} testId="qualifier-invert" onChange={(invert) => update({ qualifier: { ...q, invert } })} />
        {!q.useHue && !q.useSat && !q.useLum && <p className="hint">{t('cg.qualifierAll')}</p>}
      </Section>
      <Section title={t('cg.sec.window')} testId="secondary-section-window" changed={!sameGrade(s.window, neutralWindow())} onReset={() => update({ window: neutralWindow() })} defaultOpen={w.shape !== 'none'}>
        <Choice value={w.shape} label={t('cg.windowShape')} testId="window-shape" onChange={(shape) => update({ window: { ...w, shape } })}
          options={shapes.map((v) => ({ value: v, label: t(`cg.shape.${v}` as MessageKey) }))} />
        {w.shape !== 'none' && <>
          {ws('cx')}{ws('cy')}
          {w.shape !== 'linear' && <>{ws('w')}{ws('h')}</>}
          {w.shape === 'linear' && ws('h')}
          {ws('angle')}{ws('feather')}
          <CheckRow checked={w.invert} label={t('cg.invertWindow')} testId="window-invert" onChange={(invert) => update({ window: { ...w, invert } })} />
        </>}
        <p className="hint">{t('cg.windowHint')}</p>
      </Section>
      <Section title={t('cg.sec.adjust')} testId="secondary-section-adjust" changed={!sameGrade(s.adjust, neutralAdjust())} onReset={() => update({ adjust: neutralAdjust() })}>
        {as('hue')}{as('saturation')}{as('luminance')}{as('exposure')}{as('temperature')}{as('tint')}
      </Section>
    </div>
  );
}

export function SecondaryPanel(props: InspectorProps) {
  const { api } = props;
  const { t } = useApp();
  const items = api.grade.secondary.items;
  const [selected, setSelected] = useState<string | null>(items[0]?.id ?? null);
  const current = items.find((s) => s.id === selected) ?? items[0] ?? null;
  const setItems = (fn: (items: Secondary[]) => Secondary[]) => api.update((g) => ({ ...g, secondary: { ...g.secondary, items: fn(g.secondary.items) } }));
  const add = () => {
    const s = newSecondary(newId('sec'), t('cg.secondaryName', { n: items.length + 1 }));
    setItems((list) => [...list, s]);
    setSelected(s.id);
  };
  return (
    <div>
      <Header api={api} stage="secondary" />
      <div className="grid gap-2 border-b border-ink-700/60 p-3">
        <ul className="grid gap-1" aria-label={t('cg.secondaryList')}>
          {items.map((s) => (
            <li key={s.id} className={cx('flex items-center gap-1.5 rounded-md border px-1.5 py-1', s.id === current?.id ? 'border-accent-500/40 bg-accent-400/5' : 'border-ink-700')}>
              <input type="checkbox" className="size-3.5 accent-accent-600" checked={s.enabled} aria-label={t('cg.secondaryEnabled', { name: s.name })}
                onChange={(e) => setItems((list) => list.map((x) => (x.id === s.id ? { ...x, enabled: e.target.checked } : x)))} />
              <input value={s.name} aria-label={t('cg.secondaryRename')} onFocus={() => setSelected(s.id)} maxLength={40}
                onChange={(e) => setItems((list) => list.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)))}
                className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-xs text-ink-100 focus:bg-ink-850" />
              <span className="size-3 rounded-full border border-ink-600" style={{ background: s.qualifier.useHue ? hueColor(s.qualifier.hueCenter) : 'transparent' }} aria-hidden="true" />
              <button type="button" className="rounded px-1.5 py-0.5 text-[11px] text-ink-300 hover:bg-ink-800" onClick={() => setSelected(s.id)}
                aria-pressed={s.id === current?.id} data-testid={`secondary-select-${s.id}`}>{t('cg.edit')}</button>
              <IconButton label={t('cg.secondaryDelete', { name: s.name })} className="size-6" onClick={() => {
                setItems((list) => list.filter((x) => x.id !== s.id));
                if (api.maskPreview === s.id) api.setMaskPreview(null);
              }}><Trash2 className="size-3.5" /></IconButton>
            </li>
          ))}
        </ul>
        <Button variant="secondary" className="justify-self-start !px-2.5 !py-1.5 !text-xs" icon={<Plus className="size-3.5" />} onClick={add}
          disabled={items.length >= MAX_SECONDARIES} data-testid="secondary-add">{t('cg.secondaryAdd')}</Button>
        {!items.length && <p className="hint">{t('cg.secondaryEmpty')}</p>}
      </div>
      {current && <SecondaryEditor key={current.id} api={api} s={current} picking={props.picking} onPick={props.onPick} />}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function LookPanel({ api, library }: InspectorProps) {
  const { t } = useApp();
  const num = useNumber(api);
  const reset = useSectionReset(api, 'look');
  const lk = api.grade.look;
  const set = (patch: Partial<GradeConfig['look']>, key: string | null = null) => api.updateStage('look', patch, key);
  return (
    <div>
      <Header api={api} stage="look" />
      <Section title={t('cg.sec.lookGlobal')} testId="look-section-global" {...reset('intensity', 'skinProtect')}>
        {num('look', 'intensity')}
        {num('look', 'skinProtect')}
      </Section>
      <Section title={t('cg.sec.film')} testId="look-section-film" {...reset('filmContrast', 'highlightCompression', 'fade', 'bleach')}>
        {num('look', 'filmContrast')}
        {num('look', 'highlightCompression')}
        {num('look', 'fade')}
        {num('look', 'bleach')}
      </Section>
      <Section title={t('cg.sec.split')} testId="look-section-split" {...reset('splitShadowHue', 'splitShadowSat', 'splitHighlightHue', 'splitHighlightSat', 'splitBalance')}>
        {num('look', 'splitShadowHue', { track: HUE_TRACK })}
        {num('look', 'splitShadowSat')}
        {num('look', 'splitHighlightHue', { track: HUE_TRACK })}
        {num('look', 'splitHighlightSat')}
        {num('look', 'splitBalance')}
      </Section>
      <Section title={t('cg.sec.colorBalance')} testId="look-section-color-balance" {...reset('balanceHue', 'balanceAmount')} defaultOpen={lk.balanceAmount > 0}>
        {num('look', 'balanceHue', { track: HUE_TRACK })}
        {num('look', 'balanceAmount')}
      </Section>
      <Section title={t('cg.sec.harmony')} testId="look-section-harmony" {...reset('harmony', 'harmonyHue', 'harmonyStrength')} defaultOpen={lk.harmony !== 'off'}>
        <SelectRow label={t('cg.f.harmony')} value={lk.harmony} testId="look-harmony" onChange={(harmony) => set({ harmony })}
          options={(['off', 'complementary', 'analogous', 'triadic', 'split'] as const).map((v) => ({ value: v, label: t(`cg.harmony.${v}` as MessageKey) }))} />
        {lk.harmony !== 'off' && <>{num('look', 'harmonyHue', { track: HUE_TRACK })}{num('look', 'harmonyStrength')}</>}
        <p className="hint">{t('cg.harmonyHint')}</p>
      </Section>
      <Section title={t('cg.sec.bands')} testId="look-section-bands" {...reset('bandSaturation')} defaultOpen={lk.bandSaturation.some((v) => v !== 0)}>
        {BANDS.map((band, i) => (
          <GradeSlider key={band} label={t(`cg.band.${band}` as MessageKey)} value={lk.bandSaturation[i]} range={RANGES.look.band} testId={`look-band-${band}`}
            track={`linear-gradient(90deg, oklch(0.6 0 0), ${hueColor(BAND_HUES[i], 0.7, 0.17)})`}
            onChange={(v) => set({ bandSaturation: lk.bandSaturation.map((x, j) => (j === i ? v : x)) }, `look.band.${band}`)} />
        ))}
      </Section>
      <Section title={t('cg.sec.lookLut')} testId="look-section-lut" {...reset('lut')} defaultOpen={!!lk.lut}>
        <LutPicker label={t('cg.f.lut')} value={lk.lut} library={library} testId="look-lut" onChange={(lut, key) => set({ lut }, key ?? null)} />
      </Section>
      {lk.match && <Section title={t('cg.sec.match')} testId="look-match">
        <p className="hint">{t('cg.matchFrom', { name: lk.match.source })}</p>
        <GradeSlider label={t('cg.f.matchStrength')} value={lk.match.strength} range={RANGES.look.matchStrength} testId="look-match-strength"
          onChange={(strength) => set({ match: { ...lk.match!, strength } }, 'look.match.strength')} />
        <CheckRow checked={lk.match.matchLuma} label={t('cg.matchLuma')} onChange={(matchLuma) => set({ match: { ...lk.match!, matchLuma } })} />
        <CheckRow checked={lk.match.matchColor} label={t('cg.matchColor')} onChange={(matchColor) => set({ match: { ...lk.match!, matchColor } })} />
        <Button variant="ghost" className="justify-self-start !px-2 !py-1 !text-xs" onClick={() => set({ match: null })} data-testid="look-match-remove">{t('cg.matchRemove')}</Button>
      </Section>}
    </div>
  );
}

export function TexturePanel({ api }: InspectorProps) {
  const { t } = useApp();
  const num = useNumber(api);
  const reset = useSectionReset(api, 'texture');
  const tx = api.grade.texture;
  const open = (...keys: (keyof GradeConfig['texture'])[]) => keys.some((k) => tx[k] !== 0);
  return (
    <div>
      <Header api={api} stage="texture" />
      <Section title={t('cg.sec.detail')} testId="texture-section-detail" {...reset('sharpenAmount', 'sharpenRadius', 'sharpenThreshold', 'clarityAmount', 'clarityRadius')}>
        {num('texture', 'sharpenAmount')}{num('texture', 'sharpenRadius')}{num('texture', 'sharpenThreshold')}
        {num('texture', 'clarityAmount')}{num('texture', 'clarityRadius')}
      </Section>
      <Section title={t('cg.sec.dehaze')} {...reset('dehazeAmount', 'dehazeRadius')} defaultOpen={open('dehazeAmount')} testId="texture-section-dehaze">
        {num('texture', 'dehazeAmount')}{num('texture', 'dehazeRadius')}
      </Section>
      <Section title={t('cg.sec.glow')} {...reset('bloomAmount', 'bloomThreshold', 'bloomRadius', 'bloomHue', 'bloomTint', 'halationAmount', 'halationThreshold', 'halationRadius', 'halationHue', 'diffusionAmount', 'diffusionRadius')} defaultOpen={open('bloomAmount', 'halationAmount', 'diffusionAmount')} testId="texture-section-glow">
        {num('texture', 'bloomAmount')}{num('texture', 'bloomThreshold')}{num('texture', 'bloomRadius')}
        {num('texture', 'bloomHue', { track: HUE_TRACK })}{num('texture', 'bloomTint')}
        {num('texture', 'halationAmount')}{num('texture', 'halationThreshold')}{num('texture', 'halationRadius')}{num('texture', 'halationHue')}
        {num('texture', 'diffusionAmount')}{num('texture', 'diffusionRadius')}
      </Section>
      <Section title={t('cg.sec.grain')} {...reset('grainAmount', 'grainSize', 'grainResponse')} defaultOpen={open('grainAmount')} testId="texture-section-grain">
        {num('texture', 'grainAmount')}{num('texture', 'grainSize')}{num('texture', 'grainResponse')}
        <p className="hint">{t('cg.grainHint')}</p>
      </Section>
      <Section title={t('cg.sec.vignette')} {...reset('vignetteAmount', 'vignetteMidpoint', 'vignetteFeather', 'vignetteRoundness')} defaultOpen={open('vignetteAmount')} testId="texture-section-vignette">
        {num('texture', 'vignetteAmount')}{num('texture', 'vignetteMidpoint')}{num('texture', 'vignetteFeather')}{num('texture', 'vignetteRoundness')}
      </Section>
      <Section title={t('cg.sec.lens')} {...reset('aberration')} defaultOpen={open('aberration')} testId="texture-section-lens">
        {num('texture', 'aberration')}
      </Section>
      <Section title={t('cg.sec.denoise')} {...reset('denoise')} defaultOpen={tx.denoise !== 'off'} testId="texture-section-denoise">
        <Choice value={tx.denoise} label={t('cg.f.denoise')} testId="texture-denoise" onChange={(denoise) => api.updateStage('texture', { denoise })}
          options={(['off', 'light', 'medium', 'strong'] as const).map((v) => ({ value: v, label: t(`cg.denoise.${v}` as MessageKey) }))} />
        <p className="hint">{t('cg.denoiseHint')}</p>
      </Section>
      <p className="hint px-3 py-2">{t('cg.textureHint')}</p>
    </div>
  );
}

export function OutputPanel({ api }: InspectorProps) {
  const { t } = useApp();
  const num = useNumber(api);
  const reset = useSectionReset(api, 'output');
  const o = api.grade.output;
  return (
    <div>
      <Header api={api} stage="output" />
      <Section title={t('cg.sec.outputSpace')} testId="output-section-space" {...reset('space', 'gamutProtect')}>
        <Choice value={o.space} label={t('cg.f.space')} testId="output-space" onChange={(space) => api.updateStage('output', { space })}
          options={[{ value: 'rec709', label: 'Rec.709 (BT.1886)' }, { value: 'srgb', label: 'sRGB' }]} />
        <p className="hint">{t('cg.outputSpaceHint')}</p>
        {num('output', 'gamutProtect')}
        <p className="hint">{t('cg.gamutHint')}</p>
      </Section>
      <Section title={t('cg.sec.precision')} testId="output-section-precision" changed={api.grade.lutSize !== 33} onReset={() => api.update(g => ({ ...g, lutSize: 33 }), null)}>
        <Choice value={String(api.grade.lutSize) as '33' | '65'} label={t('cg.lutSize')} testId="output-lutsize"
          onChange={(v) => api.update((g) => ({ ...g, lutSize: v === '65' ? 65 : 33 }))}
          options={[{ value: '33', label: '33³' }, { value: '65', label: '65³' }]} />
        <p className="hint">{t('cg.lutSizeHint')}</p>
      </Section>
    </div>
  );
}
