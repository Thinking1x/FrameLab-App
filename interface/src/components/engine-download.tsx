/**
 * Points users to the packaged FrameLab Engine for Windows (release/FrameLab-Engine-win64.zip, built by
 * scripts/package-engine.mjs). The public site cannot detect a running engine (different origin), so it offers
 * both the download and a link that opens FrameLab from an engine that is already running.
 */
import { Download, ExternalLink } from 'lucide-react';
import { useApp } from '../state/app';

/**
 * Set to true once a GitHub Release with FrameLab-Engine-win64.zip is published (npm run package:engine, then upload
 * release/FrameLab-Engine-win64.zip). Until then the download link would 404, so the app offers no download and
 * shows the developer instructions (start.bat) instead.
 */
export const ENGINE_RELEASE_PUBLISHED = true;
/** Stable address of the newest GitHub Release asset. */
export const ENGINE_DOWNLOAD_URL = 'https://github.com/Thinking1x/Framelab/releases/latest/download/FrameLab-Engine-win64.zip';
/** Where the packaged engine serves FrameLab (it moves to the next free port only if 8765 is taken). */
export const ENGINE_APP_URL = 'http://127.0.0.1:8765/';
/** "Native engine not detected" text matching what users can actually get. */
export const NATIVE_MISSING_KEY = ENGINE_RELEASE_PUBLISHED ? 'eng.nativeMissing' : 'eng.nativeMissingDev';

const onEngine = () => ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);

export function EngineDownload({ compact = false, testId = 'engine-download' }: { compact?: boolean; testId?: string }) {
  const { t, native } = useApp();
  if (native) return null;
  if (!ENGINE_RELEASE_PUBLISHED) return compact ? null : <p className="hint" data-testid={testId}>{t(NATIVE_MISSING_KEY)}</p>;
  return (
    <div className="grid gap-2" data-testid={testId}>
      {!compact && <p className="hint">{t(onEngine() ? 'engine.get.local' : 'engine.get.intro')}</p>}
      <div className="flex flex-wrap gap-2">
        <a className="btn-secondary !py-1 text-xs" href={ENGINE_DOWNLOAD_URL} rel="noopener" data-testid={`${testId}-link`}>
          <Download className="size-3.5" />{t('engine.get.download')}
        </a>
        {!onEngine() && (
          <a className="btn-ghost !py-1 text-xs" href={ENGINE_APP_URL} target="_blank" rel="noopener" data-testid={`${testId}-open`}>
            <ExternalLink className="size-3.5" />{t('engine.get.open')}
          </a>
        )}
      </div>
      {!compact && <p className="hint">{t('engine.get.steps')}</p>}
    </div>
  );
}
