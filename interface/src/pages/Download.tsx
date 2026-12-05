import { CheckCircle2, Download, Info, TriangleAlert } from 'lucide-react';
import { ENGINE_DOWNLOAD_URL, ENGINE_RELEASE_PUBLISHED } from '../components/engine-download';
import { StatisticsPrivacy } from '../components/telemetry-ui';
import { Callout, PageHeader, Panel, Stat } from '../components/ui';
import { telemetryConfigured } from '../lib/telemetry';
import { useApp } from '../state/app';

export function DownloadPage() {
  const { native, t } = useApp();
  const statisticsConfigured = telemetryConfigured();
  const ffmpegVersion = native?.ffmpegVersion.match(/^ffmpeg version\s+n?(\d+(?:\.\d+)*)/i)?.[1] ?? '';

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5" data-testid="download-page">
      {native?.desktop ? (
        <Callout tone="emerald" icon={<CheckCircle2 className="size-4" aria-hidden="true" />} testId="download-desktop-note">
          {t('download.desktopNote', { version: ffmpegVersion })}
        </Callout>
      ) : native && (
        <Callout tone="emerald" icon={<CheckCircle2 className="size-4" aria-hidden="true" />}>
          {t('download.engineNote')}
        </Callout>
      )}

      <section className="grid-glow rounded-2xl border border-ink-700/80 bg-ink-900/95 p-5 sm:p-7">
        <img src="./icon.png" alt="" className="mb-4 size-12 rounded-xl ring-1 ring-white/10" />
        <PageHeader title={t('download.title')} subtitle={t('download.pitch')} />
        {!ENGINE_RELEASE_PUBLISHED ? (
          <Callout tone="sky" icon={<Info className="size-4" aria-hidden="true" />} testId="download-unpublished">
            {t('download.unpublished')}
          </Callout>
        ) : !native?.desktop && (
          <a className="btn-primary" href={ENGINE_DOWNLOAD_URL} rel="noopener" data-testid="download-link">
            <Download className="size-4" aria-hidden="true" />{t('download.action')}
          </a>
        )}
        <p className="mt-3 text-xs font-medium text-ink-400">{t('download.meta')}</p>
      </section>

      <div className="grid gap-2.5 md:grid-cols-3">
        <Stat label={t('download.feature.speedLabel')} value={t('download.feature.speed')} />
        <Stat label={t('download.feature.windowLabel')} value={t('download.feature.window')} />
        <Stat label={t('download.feature.privacyLabel')} value={t(statisticsConfigured ? 'download.feature.privacyWithStatistics' : 'download.feature.privacy')} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[1.2fr_1fr]">
        <Panel title={t('download.steps.title')} bodyClass="space-y-4 text-sm leading-relaxed text-ink-300">
          <ol className="list-decimal space-y-3 pl-5 marker:font-semibold marker:text-accent-300">
            <li className="pl-1">{t('download.steps.unzip')}</li>
            <li className="space-y-2.5 pl-1">
              <p>{t('download.steps.open')}</p>
              <Callout icon={<TriangleAlert className="size-4" aria-hidden="true" />}>
                {t('download.steps.smartScreen')} <strong>{t('download.steps.smartScreenAction')}</strong>.{' '}
                {t('download.steps.smartScreenWhy')}
              </Callout>
            </li>
            <li className="pl-1">{t('download.steps.close')}</li>
          </ol>
          <p className="border-t border-ink-800 pt-4 text-ink-400">
            {t('download.steps.hardware', { panel: t('hardware.title'), page: t('nav.engine') })}
          </p>
        </Panel>

        <div className="grid gap-5">
          <Panel title={t('download.requirements.title')} bodyClass="space-y-2 break-words text-sm leading-relaxed text-ink-300">
            <p>{t('download.requirements.system')}</p>
            <p>{t('download.requirements.archive')}</p>
          </Panel>

          <Panel title={t('download.folder.title')} bodyClass="text-sm leading-relaxed text-ink-300">
            <ul className="list-disc space-y-2 pl-5 marker:text-ink-500">
              <li><code className="text-ink-100">{t('download.folder.exe')}</code></li>
              <li>
                <code className="text-ink-100">{t('download.folder.browserFile')}</code>
                <p>{t('download.folder.browser')}</p>
              </li>
              <li>
                <code className="text-ink-100">{t('download.folder.debugFile')}</code>
                <p>{t('download.folder.debug')}</p>
              </li>
              <li><code className="text-ink-100">{t('download.folder.readme')}</code></li>
              <li>{t('download.folder.licenses')}</li>
              <li>{t('download.folder.app')}</li>
            </ul>
          </Panel>
        </div>
      </div>

      <Panel title={t('download.privacy.title')} bodyClass="space-y-3 break-words text-sm leading-relaxed text-ink-300">
        <p>
          {t(statisticsConfigured ? 'download.privacy.bodyWithStatistics' : 'download.privacy.body')}
          {statisticsConfigured && <> <StatisticsPrivacy /></>}
        </p>
        <p>{t('download.privacy.uninstall')}</p>
      </Panel>
    </div>
  );
}
