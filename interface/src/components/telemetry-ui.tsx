import { Info, Shield } from 'lucide-react';
import { useApp } from '../state/app';
import { Button } from './ui';

export const usageSettingsHref = '#/settings?section=usage-statistics';
const settingsLinkClass = 'text-accent-300 underline underline-offset-2 hover:text-accent-200';

export function StatisticsPrivacy() {
  const { t } = useApp();
  return <>{t('telemetry.summary')} <a className={settingsLinkClass} href={usageSettingsHref}>{t('telemetry.manage')}</a></>;
}

export function TelemetryNotice() {
  const { t, updatePrefs } = useApp();

  return (
    <div className="pointer-events-none sticky bottom-0 z-20 px-4 pb-4 sm:px-6 lg:px-7">
      <aside aria-labelledby="telemetry-notice-title" data-testid="telemetry-notice" className="panel pointer-events-auto max-w-md border-ink-600 bg-ink-900 p-4 shadow-lg shadow-black/40">
        <h2 id="telemetry-notice-title" className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-ink-100">
          <Info className="size-4 text-accent-300" aria-hidden="true" /> {t('telemetry.title')}
        </h2>
        <p className="text-xs leading-relaxed text-ink-300">{t('telemetry.summary')} {t('telemetry.data')}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button variant="primary" className="!min-h-8 !px-3 !py-1 text-xs" data-testid="telemetry-ok" onClick={() => updatePrefs({ telemetryNotice: true })}>{t('telemetry.ok')}</Button>
          <Button className="!min-h-8 !px-3 !py-1 text-xs" data-testid="telemetry-off" onClick={() => updatePrefs({ telemetry: false, telemetryNotice: true })}>{t('telemetry.off')}</Button>
          <a className={`${settingsLinkClass} text-xs`} href={usageSettingsHref}>{t('telemetry.settingsLink')}</a>
        </div>
      </aside>
    </div>
  );
}

export function BlockedScreen({ message }: { message: string | null }) {
  const { t } = useApp();

  return (
    <section data-testid="blocked-screen" aria-labelledby="blocked-title" className="panel grid min-h-[50vh] w-full place-items-center px-5 py-10 text-center">
      <div className="flex w-full max-w-lg flex-col items-center gap-4">
        <span className="grid size-11 place-items-center rounded-xl border border-ink-700 bg-ink-850 text-accent-300"><Shield className="size-5" aria-hidden="true" /></span>
        <h1 id="blocked-title" className="text-xl font-semibold text-ink-100">{t('telemetry.blockedTitle')}</h1>
        {message && <p className="max-w-full whitespace-pre-wrap break-words text-sm text-ink-200">{message}</p>}
        <p className="text-sm text-ink-400">{t('telemetry.blockedHint')}</p>
        <a className="btn-secondary" href={usageSettingsHref}>{t('nav.settings')}</a>
      </div>
    </section>
  );
}
