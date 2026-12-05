import { useEffect, useState } from 'react';

/** Hash routing works on GitHub Pages and the native server without rewrites. */
export const ROUTES = ['home', 'optimizer', 'auto-color', 'patcher', 'inspector', 'structure', 'research', 'delivery', 'engine', 'hybrid', 'batch', 'presets', 'download', 'docs', 'settings'] as const;
export type Route = (typeof ROUTES)[number];

function parse(): Route {
  const h = window.location.hash.replace(/^#\/?/, '').split(/[?#]/)[0];
  return (ROUTES as readonly string[]).includes(h) ? (h as Route) : 'home';
}

export function navigate(r: Route) {
  window.location.hash = `/${r}`;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const on = () => {
      setRoute(parse());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
