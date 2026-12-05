import { Archive, ArrowRight, Clapperboard, Download, FlaskConical, Lock, ScanSearch, SlidersHorizontal, Sparkles, TriangleAlert, WandSparkles, Wrench } from 'lucide-react';
import type { MessageKey } from '../i18n/en';
import { Badge } from '../components/ui';
import { telemetryConfigured } from '../lib/telemetry';
import { navigate, type Route } from '../router';
import { useApp } from '../state/app';

const MODES: { icon: typeof Archive; title: MessageKey; desc: MessageKey; tone: 'accent' | 'sky' | 'violet' | 'amber'; badge: MessageKey }[] = [
  { icon: Archive, title: 'mode.remux.title', desc: 'mode.remux.desc', tone: 'accent', badge: 'mode.badge.instant' },
  { icon: Clapperboard, title: 'mode.export.title', desc: 'mode.export.desc', tone: 'sky', badge: 'mode.badge.encode' },
  { icon: Sparkles, title: 'mode.enhance.title', desc: 'mode.enhance.desc', tone: 'violet', badge: 'mode.badge.encode' },
  { icon: FlaskConical, title: 'mode.experimental.title', desc: 'mode.experimental.desc', tone: 'amber', badge: 'mode.badge.experimental' },
];

const WORKSPACES: {
  route: Route;
  icon: typeof SlidersHorizontal;
  title: MessageKey;
  desc: MessageKey;
  badge: MessageKey;
  tone: 'sky' | 'violet' | 'slate';
  featured?: boolean;
  grading?: boolean;
}[] = [
  { route: 'optimizer', icon: SlidersHorizontal, title: 'nav.optimizer', desc: 'mode.export.short', badge: 'mode.badge.encode', tone: 'sky', featured: true },
  { route: 'auto-color', icon: WandSparkles, title: 'nav.auto-color', desc: 'mode.enhance.desc', badge: 'mode.badge.encode', tone: 'violet', grading: true },
  { route: 'patcher', icon: Wrench, title: 'nav.patcher', desc: 'patcher.intro', badge: 'mode.badge.browser', tone: 'slate' },
  { route: 'inspector', icon: ScanSearch, title: 'nav.inspector', desc: 'ins.subtitle', badge: 'mode.badge.browser', tone: 'slate' },
];

export function HomePage() {
  const { t, native } = useApp();
  const statisticsConfigured = telemetryConfigured();
  const steps: MessageKey[] = ['home.step1', 'home.step2', 'home.step3', 'home.step4', 'home.step5', 'home.step6'];

  return (
    <div className="mx-auto flex max-w-[84rem] flex-col gap-8">
      <section className="grid-glow relative overflow-hidden rounded-2xl border border-ink-700/80 bg-ink-900/95 px-6 py-8 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset] sm:px-8 sm:py-10">
        <div className="flex flex-wrap items-center gap-3">
          <img src="./icon.png" alt="" className="size-10 rounded-xl ring-1 ring-white/10" />
          <div className="inline-flex items-center gap-2 rounded-full border border-accent-400/30 bg-accent-400/10 px-3 py-1 text-xs font-medium text-accent-300">
            <span className="h-1.5 w-1.5 rounded-full bg-accent-400" /> {t(statisticsConfigured ? 'home.kickerWithStatistics' : 'home.kicker')}
          </div>
        </div>
        <h1 className="mt-5 max-w-3xl text-3xl font-semibold tracking-tight text-ink-100 sm:text-5xl" data-testid="home-title">
          {t('home.title')}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-300 sm:text-base">{t('home.subtitle')}</p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <button type="button" className="btn-primary !px-5 !py-2.5" onClick={() => navigate('optimizer')} data-testid="home-cta">
            {t('home.cta')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className="btn-secondary !px-4 !py-2.5" onClick={() => navigate('auto-color')}>
            <WandSparkles className="h-4 w-4 text-accent-300" aria-hidden="true" /> {t('home.openGrading')}
          </button>
          <button type="button" className="btn-secondary !px-4 !py-2.5" onClick={() => navigate('inspector')}>
            <ScanSearch className="h-4 w-4 text-ink-300" aria-hidden="true" /> {t('home.cta2')}
          </button>
        </div>
      </section>

      {!native?.desktop && (
        <a
          href="#/download"
          data-testid="home-download-banner"
          className="group flex items-center gap-3 rounded-xl border border-ink-700/80 bg-ink-900/90 px-4 py-3 text-sm font-medium text-ink-200 transition hover:border-accent-400/40 hover:bg-ink-850 motion-reduce:transition-none"
        >
          <Download className="size-4 shrink-0 text-accent-300" aria-hidden="true" />
          <span className="flex-1">{t('home.downloadBanner')}</span>
          <ArrowRight className="size-4 shrink-0 text-ink-400 group-hover:text-accent-300" aria-hidden="true" />
        </a>
      )}

      <section>
        <div className="kicker mb-3">{t('home.workspaces')}</div>
        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
          {WORKSPACES.map((ws) => (
            <button
              key={ws.route}
              type="button"
              onClick={() => navigate(ws.route)}
              className={`group flex flex-col gap-2.5 rounded-xl border p-4 text-left transition motion-reduce:transition-none ${
                ws.grading
                  ? 'auto-color-nav'
                  : ws.featured
                    ? 'border-accent-400/35 bg-accent-400/[0.06] hover:border-accent-400/60 hover:bg-accent-400/[0.1]'
                    : 'border-ink-700/80 bg-ink-900/90 hover:border-ink-500 hover:bg-ink-850'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`grid size-9 place-items-center rounded-lg border ${
                  ws.featured ? 'border-accent-400/40 bg-accent-400/10 text-accent-300' : 'border-ink-700 bg-ink-850 text-ink-200'
                }`}>
                  <ws.icon className="size-4" aria-hidden="true" />
                </span>
                <Badge tone={ws.tone} className="!rounded-full">{t(ws.badge)}</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-[15px] font-semibold text-ink-100">{t(ws.title)}</div>
                <ArrowRight className="size-4 shrink-0 text-ink-500 transition-transform group-hover:translate-x-0.5 group-hover:text-ink-200 motion-reduce:transition-none" aria-hidden="true" />
              </div>
              <p className="line-clamp-2 text-xs leading-relaxed text-ink-400">{t(ws.desc)}</p>
            </button>
          ))}
        </div>
      </section>

      <section>
        <div className="kicker mb-3">{t('home.modes')}</div>
        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
          {MODES.map((m) => (
            <div key={m.title} className="panel flex flex-col gap-3 p-4.5">
              <div className="flex items-center justify-between gap-2">
                <span className="grid size-9 place-items-center rounded-lg border border-ink-700/80 bg-ink-850 text-accent-300">
                  <m.icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <Badge tone={m.tone}>{t(m.badge)}</Badge>
              </div>
              <div className="text-[15px] font-semibold text-ink-100">{t(m.title)}</div>
              <p className="text-xs leading-relaxed text-ink-400">{t(m.desc)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-3.5 lg:grid-cols-2">
        <div className="panel flex gap-4 p-5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-accent-400/30 bg-accent-400/10 text-accent-300">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="text-[15px] font-semibold text-ink-100">{t('home.privacy.title')}</div>
            <p className="mt-1 text-xs leading-relaxed text-ink-400 sm:text-[13px]">{t(statisticsConfigured ? 'home.privacy.bodyWithStatistics' : 'home.privacy.body')}</p>
          </div>
        </div>
        <div className="panel flex gap-4 p-5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-amber-400/30 bg-amber-400/10 text-amber-300">
            <TriangleAlert className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="text-[15px] font-semibold text-ink-100">{t('home.honest.title')}</div>
            <p className="mt-1 text-xs leading-relaxed text-ink-400 sm:text-[13px]">{t('home.honest.body')}</p>
          </div>
        </div>
      </section>

      <section>
        <div className="kicker mb-3">{t('home.workflow')}</div>
        <ol className="grid gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {steps.map((s, i) => (
            <li key={s} className={`panel p-3.5 ${i === 4 ? 'border-accent-400/40 bg-accent-400/[0.06]' : ''}`}>
              <div className="mono text-[11px] text-ink-500">0{i + 1}</div>
              <div className={`mt-1 text-xs font-medium sm:text-sm ${i === 4 ? 'text-accent-300' : 'text-ink-200'}`}>{t(s)}</div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
