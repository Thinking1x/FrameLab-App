import { useSyncExternalStore } from 'react';
import { BANDS, BAND_HUES, MAX_CURVE_POINTS } from '../../lib/grading/config';
import { useApp } from '../../state/app';
import { Button, cx } from '../ui';
import { GradeSlider, hueColor } from './controls';
import {
  canSetHuePoint, curveFunction, findHuePoint, hueDistance, hueSliderScale, isBandHue,
  nearestBand, PICKER_CURVES, removeHuePoint, setHuePoint, wrapHue,
} from './hue-bands';
import { HueStrip } from './HueStrip';
import type { GradeSessionApi } from './session';

let selectedHue = BAND_HUES[0];
const hueListeners = new Set<() => void>();
function subscribeHue(listener: () => void) {
  hueListeners.add(listener);
  return () => { hueListeners.delete(listener); };
}
function selectHue(hue: number) {
  if (selectedHue === hue) return;
  selectedHue = hue;
  hueListeners.forEach(listener => listener());
}

const labels = { hueHue: 'cg.f.adjust.hue', hueSat: 'cg.f.saturation', hueLum: 'cg.huePickerLightness' } as const;

export function HuePicker({ api }: { api: GradeSessionApi }) {
  const { t } = useApp();
  const hue = useSyncExternalStore(subscribeHue, () => selectedHue);
  const curves = api.grade.curves;
  const band = t(`cg.band.${BANDS[nearestBand(hue)]}`);
  const degrees = Number(hue.toFixed(3));
  const markers: number[] = [];
  for (const id of PICKER_CURVES) {
    for (const point of curves[id].points) {
      const x = wrapHue(point.x);
      if (!isBandHue(x) && !markers.some(marker => hueDistance(x, marker) <= 1)) markers.push(x);
    }
  }
  const canRemove = PICKER_CURVES.some(id => {
    const point = findHuePoint(curves[id].points, hue);
    return point !== undefined && !isBandHue(point.x);
  });

  return (
    <div className="grade-readouts grid min-w-0 gap-2 rounded-lg border border-ink-700/80 bg-ink-900 p-2" data-testid="hue-picker">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
        <HueStrip hue={hue} valueText={t('cg.huePickerValue', { degrees, band })} markers={markers} onChange={selectHue} />
        <div className="grid content-between gap-1">
          <div className="label flex flex-wrap items-center gap-x-1.5 gap-y-0.5" data-testid="hue-picker-readout">
            <span className="size-3 shrink-0 rounded-full ring-1 ring-white/25" style={{ background: hueColor(hue) }} aria-hidden="true" />
            {band} <span className="mono px-1.5 py-0.5">{degrees}°</span>
          </div>
          {PICKER_CURVES.map(id => {
            const curve = curves[id];
            const { scale, range, format } = hueSliderScale(id);
            const full = !canSetHuePoint(curve, hue);
            const key = `huepick.${id}`;
            return (
              <div key={id} className={cx(!curve.enabled && 'opacity-60')}>
                <GradeSlider label={t(labels[id])} value={curveFunction('hue', curve)(hue) * scale} range={range} format={format}
                  testId={`hue-picker-${id}`} disabled={!curve.enabled || full}
                  hint={!curve.enabled ? t('cg.huePickerCurveOff') : full ? t('cg.huePointLimit', { max: MAX_CURVE_POINTS }) : undefined}
                  onDrag={(active) => api.setPointerGesture(key, active)}
                  onChange={(value) => {
                    const current = api.latest.current.history.present.curves[id];
                    if (current.enabled) api.updateStage('curves', { [id]: setHuePoint(current, hue, value / scale) }, key);
                  }} />
              </div>
            );
          })}
          <Button type="button" variant="ghost" className="min-h-7! justify-self-start border border-ink-700 bg-ink-850 px-2! py-1! text-xs!" disabled={!canRemove}
            data-testid="hue-picker-remove" onClick={() => {
              const { hueHue, hueSat, hueLum } = api.latest.current.history.present.curves;
              api.updateStage('curves', {
                hueHue: removeHuePoint(hueHue, hue), hueSat: removeHuePoint(hueSat, hue), hueLum: removeHuePoint(hueLum, hue),
              }, null);
            }}>{t('cg.huePickerRemove')}</Button>
        </div>
      </div>
      <p className="hint">{t('cg.huePickerHint')}</p>
    </div>
  );
}
