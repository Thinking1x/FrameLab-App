import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { BookOpen, Box, Cpu, Download, Film, FlaskConical, House, Layers, Menu, Network, ScanSearch, Settings, SlidersHorizontal, WandSparkles, Wrench, X } from 'lucide-react';
import { DesktopStatusBar, MobileGpuStatus, SidebarEngineCard } from './components/app-status';
import { PerformanceOverlay } from './components/perf-overlay';
import { BlockedScreen, TelemetryNotice } from './components/telemetry-ui';
import type { MessageKey } from './i18n/en';
import { ROUTES, useRoute, type Route } from './router';
import { useApp } from './state/app';
import { useTelemetrySession } from './state/telemetry';

const Workspaces = lazy(() => import('./pages/Workspaces'));

const icons: Record<Route, typeof House> = {
  home: House, optimizer: SlidersHorizontal, 'auto-color': WandSparkles, patcher: Wrench, inspector: ScanSearch, structure: Box,
  research: FlaskConical, delivery: Network, engine: Cpu, hybrid: Network, batch: Layers,
  presets: Film, download: Download, docs: BookOpen, settings: Settings,
};

type NavGroup = { key: MessageKey; items: Route[] };

const BASE_GROUPS: NavGroup[] = [
  { key: 'nav.group.create', items: ['home', 'optimizer', 'auto-color', 'patcher', 'batch'] },
  { key: 'nav.group.analyze', items: ['inspector', 'structure', 'research', 'delivery'] },
  { key: 'nav.group.engines', items: ['engine', 'hybrid'] },
  { key: 'nav.group.library', items: ['presets'] },
];
const SYSTEM_GROUP: NavGroup = { key: 'nav.group.system', items: ['download', 'settings', 'docs'] };

const GROUPED_ROUTES = new Set<Route>([...BASE_GROUPS, SYSTEM_GROUP].flatMap((g) => g.items));
const UNLISTED_ROUTES = ROUTES.filter((r) => !GROUPED_ROUTES.has(r));
const NAV_GROUPS = BASE_GROUPS.map((g, i) =>
  i === BASE_GROUPS.length - 1 && UNLISTED_ROUTES.length > 0
    ? { ...g, items: [...g.items, ...UNLISTED_ROUTES] }
    : g,
);

function NavigationGroup({ group, route, closeMenu }: { group: NavGroup; route: Route; closeMenu: () => void }) {
  const { prefs, t } = useApp();

  return (
    <div className="border-t border-ink-800 px-2.5 pt-2 first:border-t-0 first:pt-0">
      <div className="mb-1 px-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-400">{t(group.key)}</div>
      <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1 lg:gap-0.5">
        {group.items.map((item) => {
          const Icon = icons[item];
          const current = item === route;
          const count = item === 'presets' ? prefs.customPresets.length : 0;
          const style = item === 'auto-color'
            ? 'auto-color-nav'
            : current
              ? 'bg-accent-400/12 text-accent-300 ring-1 ring-inset ring-accent-400/25'
              : 'text-ink-300 hover:bg-ink-800/80 hover:text-ink-100';
          return (
            <li key={item}>
              <a
                href={`#/${item}`}
                aria-current={current ? 'page' : undefined}
                aria-describedby={count > 0 ? 'nav-custom-presets-count' : undefined}
                className={`relative flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition motion-reduce:transition-none lg:min-h-8 ${style} ${
                  current ? 'before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-accent-500' : ''
                }`}
                onClick={closeMenu}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t(`nav.${item}`)}</span>
                {count > 0 && (
                  <>
                    <span className="mono ml-auto shrink-0 rounded-full border border-ink-700 bg-ink-800 px-1.5 text-[10px] text-ink-200" aria-hidden="true">{count}</span>
                    <span className="sr-only" id="nav-custom-presets-count">{t('nav.presets.count', { count })}</span>
                  </>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function App() {
  const { ready, t } = useApp();
  const route = useRoute();
  const { block, noticeVisible } = useTelemetrySession();
  const showBlock = block.blocked && route !== 'settings';
  const [menuOpen, setMenuOpen] = useState(false);
  const [patcher, setPatcher] = useState<{ Page: ComponentType } | 'failed'>();
  useEffect(() => {
    document.title = route === 'home' ? 'FrameLab' : `${t(`nav.${route}`)} · FrameLab`;
  }, [route, t]);
  useEffect(() => {
    if (showBlock || route !== 'patcher' || patcher) return;
    let current = true;
    void import('./pages/Patcher').then(
      ({ PatcherPage }) => { if (current) setPatcher({ Page: PatcherPage }); },
      () => { if (current) setPatcher('failed'); },
    );
    return () => { current = false; };
  }, [route, patcher, showBlock]);
  const loading = <p className="hint" role="status">{t('app.loadingWorkspace')}</p>;

  return (
    <div className="min-h-dvh bg-ink-950 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      {/* Mobile / tablet header */}
      <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-ink-800 bg-ink-900/95 px-4 backdrop-blur lg:hidden">
        <a href="#/home" className="inline-flex shrink-0 items-center gap-2.5" onClick={() => setMenuOpen(false)}>
          <img src="./icon.png" alt="" className="size-8 rounded-lg ring-1 ring-white/10" />
          <span className="text-base font-semibold tracking-tight text-ink-100">FrameLab</span>
        </a>
        <div className="flex min-w-0 items-center gap-2">
          <MobileGpuStatus />
          <button
            type="button"
            className="btn-ghost shrink-0 !min-h-9 !px-2.5"
            aria-controls="app-navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X className="size-4" aria-hidden="true" /> : <Menu className="size-4" aria-hidden="true" />}
            {t('app.menu')}
          </button>
        </div>
      </header>

      {/* Persistent desktop left rail / mobile drawer */}
      <aside
        className={`${menuOpen ? 'flex' : 'hidden'} flex-col border-b border-ink-800 bg-ink-900 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:border-b-0 lg:border-r`}
      >
        <div className="hidden shrink-0 items-center gap-3 border-b border-ink-800/90 px-4 py-3.5 lg:flex">
          <a href="#/home" className="group flex min-w-0 items-center gap-2.5" onClick={() => setMenuOpen(false)}>
            <img src="./icon.png" alt="" className="size-8 shrink-0 rounded-lg ring-1 ring-white/10" />
            <div className="min-w-0">
              <div className="text-[15px] font-semibold leading-tight tracking-tight text-ink-100">FrameLab</div>
              <div className="line-clamp-2 text-[11px] leading-tight text-ink-400">{t('app.tagline')}</div>
            </div>
          </a>
        </div>

        <nav id="app-navigation" aria-label={t('app.menu')} className="flex min-h-0 flex-1 flex-col gap-2 pb-2 pt-3">
          <div className="scrollbar-thin flex min-h-0 flex-col gap-2 lg:flex-1 lg:overflow-y-auto">
            {NAV_GROUPS.map((group) => (
              <NavigationGroup key={group.key} group={group} route={route} closeMenu={() => setMenuOpen(false)} />
            ))}
          </div>
          <div className="shrink-0 border-t border-ink-800 pt-2">
            <NavigationGroup group={SYSTEM_GROUP} route={route} closeMenu={() => setMenuOpen(false)} />
          </div>
        </nav>

        <div className="shrink-0 border-t border-ink-800/90 px-3.5 py-3">
          <SidebarEngineCard closeMenu={() => setMenuOpen(false)} />
        </div>
      </aside>

      <div className="flex min-h-[calc(100dvh-3.5rem)] min-w-0 flex-col lg:min-h-dvh">
        <DesktopStatusBar route={route} />
        <PerformanceOverlay />
        <main className={`min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-7 lg:py-6${showBlock ? ' flex' : ''}`} aria-busy={!ready}>
          {ready && (showBlock ? <BlockedScreen message={block.message} /> : route === 'patcher'
            ? patcher === 'failed'
              ? <p className="error-message text-sm text-red-300" role="alert">{t('patcher.loadError')}</p>
              : patcher ? <patcher.Page /> : loading
            : <Suspense fallback={loading}><Workspaces route={route} /></Suspense>)}
        </main>
        {noticeVisible && <TelemetryNotice />}
      </div>
    </div>
  );
}
