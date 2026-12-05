import { useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { useApp } from '../state/app';
import { Badge, Button, Field, PageHeader, Panel, Segmented, Toggle } from '../components/ui';
import { EngineDownload } from '../components/engine-download';
import { usageSettingsHref } from '../components/telemetry-ui';
import { clearPrefs, DEFAULT_PREFS, type EnginePref, type OverlayMode } from '../lib/prefs';
import { wasmEngine } from '../lib/ffmpeg/wasm';
import { forgetMe, telemetryConfigured } from '../lib/telemetry';

declare const __APP_VERSION__: string;

export function SettingsPage() {
  const { t, prefs, updatePrefs, native, recheckNative } = useApp();
  const statisticsConfigured = telemetryConfigured();
  const statisticsPanel = useRef<HTMLDivElement>(null);
  const [wasmState, setWasmState] = useState<{ loading: boolean; caps?: { filters: number; encoders: number }; error?: string }>({ loading: false });
  const [cleared, setCleared] = useState(false);
  const [forgetStatus, setForgetStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');

  useEffect(() => {
    if (!statisticsConfigured) return;
    const focusStatistics = () => {
      if (window.location.hash !== usageSettingsHref) return;
      statisticsPanel.current?.scrollIntoView({ block: 'start' });
      statisticsPanel.current?.focus({ preventScroll: true });
    };
    focusStatistics();
    window.addEventListener('hashchange', focusStatistics);
    return () => window.removeEventListener('hashchange', focusStatistics);
  }, [statisticsConfigured]);

  const deleteStatistics = async () => {
    setForgetStatus('pending');
    const forgotten = await forgetMe().catch(() => false);
    setForgetStatus(forgotten ? 'success' : 'error');
  };

  const loadWasm = async () => {
    setWasmState({ loading: true });
    try {
      const caps = await wasmEngine.caps();
      setWasmState({ loading: false, caps: { filters: caps.filters.size, encoders: caps.encoders.size } });
    } catch (e) {
      setWasmState({ loading: false, error: (e as Error).message });
    }
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <PageHeader title={t('settings.title')} />
      <Panel kicker={t('settings.language')}>
        <Segmented testId="lang-select" value={prefs.lang} onChange={(lang) => updatePrefs({ lang })} options={[{ value: 'en' as const, label: t('settings.language.en') }, { value: 'vi' as const, label: t('settings.language.vi') }]} />
      </Panel>
      <Panel kicker={t('settings.engine')}>
        <div className="flex flex-col gap-5">
          <Segmented<EnginePref>
            value={prefs.engine}
            onChange={(engine) => updatePrefs({ engine })}
            options={[
              { value: 'auto', label: t('settings.engine.auto') },
              { value: 'wasm', label: t('settings.engine.wasm') },
              { value: 'wasm-mt', label: t('eng.wasmMt') },
              { value: 'wasm-custom', label: t('eng.wasmCustom') },
              { value: 'native', label: t('settings.engine.native') },
            ]}
          />
          <Field label={t('settings.native')}>
            <div className="flex flex-wrap items-center gap-3">
              {native ? <Badge tone="emerald">{t('settings.native.ok', { version: native.ffmpegVersion.split(' ').slice(0, 3).join(' ') })}</Badge> : <Badge>{t('settings.native.missing')}</Badge>}
              <Button variant="ghost" className="!py-1 text-xs" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void recheckNative()}>{t('settings.native.recheck')}</Button>
            </div>
            <EngineDownload testId="settings-engine-download" />
          </Field>
          <Field label={t('settings.wasm')}>
            <div className="flex flex-wrap items-center gap-3" data-testid="wasm-status">
              {wasmState.caps ? (
                <Badge tone="emerald">{t('settings.wasm.loaded', { filters: wasmState.caps.filters, encoders: wasmState.caps.encoders })}</Badge>
              ) : (
                <span className="text-xs text-ink-400">{t('settings.wasm.idle')}</span>
              )}
              {!wasmState.caps && (
                <Button variant="secondary" className="!py-1 text-xs" disabled={wasmState.loading} icon={wasmState.loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : undefined} onClick={loadWasm} data-testid="wasm-load">
                  {wasmState.loading ? t('settings.wasm.loading') : t('settings.wasm.load')}
                </Button>
              )}
            </div>
            {wasmState.error && <p className="error-message text-xs text-red-300">{wasmState.error}</p>}
          </Field>
          <fieldset className="min-w-0 space-y-1.5">
            <legend className="label mb-1.5">{t('settings.overlay')}</legend>
            <Segmented<OverlayMode>
              testId="overlay-select"
              value={prefs.overlay}
              onChange={(overlay) => updatePrefs({ overlay })}
              options={[
                { value: 'off', label: t('settings.overlay.off') },
                { value: 'jobs', label: t('settings.overlay.jobs') },
                { value: 'always', label: t('settings.overlay.always') },
              ]}
            />
            <p className="hint">{t('settings.overlay.hint')}</p>
            {!native && <p className="hint">{t('settings.overlay.inactive')}</p>}
          </fieldset>
        </div>
      </Panel>
      <Panel kicker={t('settings.storage')}>
        <p className="mb-3 text-sm text-ink-400">{t('settings.storage.desc')}</p>
        <Button
          variant="danger"
          icon={<Trash2 className="h-4 w-4" />}
          onClick={async () => {
            await clearPrefs();
            updatePrefs({ ...DEFAULT_PREFS, lang: prefs.lang });
            setCleared(true);
          }}
        >
          {t('settings.storage.clear')}
        </Button>
        {cleared && <span className="ml-3 text-xs text-emerald-300">{t('settings.storage.cleared')}</span>}
      </Panel>
      <Panel kicker={t('settings.privacy')} bodyClass="space-y-2 text-sm leading-relaxed text-ink-300">
        <p>{t(statisticsConfigured ? 'settings.privacy.bodyWithStatistics' : 'settings.privacy.body')}</p>
      </Panel>
      {statisticsConfigured && (
        <div id="usage-statistics" ref={statisticsPanel} tabIndex={-1} className="scroll-mt-20">
          <Panel title={t('telemetry.title')} bodyClass="space-y-3">
            <Toggle checked={prefs.telemetry} onChange={(telemetry) => updatePrefs({ telemetry })} label={t('telemetry.toggle')} testId="telemetry-toggle" />
            <p className="text-sm leading-relaxed text-ink-300">{t('telemetry.summary')} {t('telemetry.data')}</p>
            <p className="hint">{t('telemetry.retention')}</p>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="danger" icon={<Trash2 className="size-4" aria-hidden="true" />} data-testid="telemetry-forget" onClick={() => void deleteStatistics()} disabled={forgetStatus === 'pending'}>
                {t('telemetry.forget')}
              </Button>
              {forgetStatus === 'success' && <span role="status" className="text-xs text-emerald-300">{t('telemetry.forgetSuccess')}</span>}
              {forgetStatus === 'error' && <span role="alert" className="text-xs text-red-300">{t('telemetry.forgetError')}</span>}
            </div>
          </Panel>
        </div>
      )}
      <Panel kicker={t('settings.about')}>
        <p className="text-sm leading-relaxed text-ink-300">{t('settings.about.body', { version: __APP_VERSION__ })}</p>
      </Panel>
    </div>
  );
}
