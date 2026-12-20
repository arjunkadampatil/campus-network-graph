import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';

const NAV = [
  { to: '/', label: 'Overview', end: true },
  { to: '/explore', label: 'Explore' },
  { to: '/paths', label: 'Path finder' },
  { to: '/small-world', label: 'Small world' },
  { to: '/your-network', label: 'Your network' },
  { to: '/methods', label: 'Methods' },
  { to: '/about', label: 'About' },
];

const subscribeTheme = (cb: () => void) => {
  window.addEventListener('themechange', cb);
  return () => window.removeEventListener('themechange', cb);
};

function ThemeToggle() {
  const dark = useSyncExternalStore(subscribeTheme, () => document.documentElement.classList.contains('dark'), () => false);
  return (
    <button
      type="button"
      onClick={() => {
        document.documentElement.classList.toggle('dark', !dark);
        localStorage.setItem('theme', dark ? 'light' : 'dark');
        window.dispatchEvent(new Event('themechange'));
      }}
      className="btn btn-ghost h-10 w-10 shrink-0 px-0"
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        )}
      </svg>
    </button>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="btn btn-primary sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 pt-2.5 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2" aria-label="Campus Network Graph, home">
            <img src="/favicon.svg" alt="" width="28" height="28" />
            <span className="truncate font-display text-base font-extrabold tracking-tight text-slate-900 sm:text-lg dark:text-white">
              Campus <span className="text-primary dark:text-indigo-300">Network</span> Graph
            </span>
          </Link>
          <div className="flex-1" />
          <ThemeToggle />
        </div>
        <nav aria-label="Main" className="mx-auto max-w-6xl overflow-x-auto px-1 sm:px-4">
          <ul className="flex min-w-max gap-1 py-1.5">
            {NAV.map((n) => (
              <li key={n.to}>
                <NavLink
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) =>
                    `block rounded-card px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-primary-soft text-primary dark:bg-indigo-500/15 dark:text-indigo-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`
                  }
                >
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main id="main" className="mx-auto min-h-svh w-full max-w-6xl flex-1 px-3 py-6 sm:px-6 sm:py-8">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white text-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-3 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="muted">
            Students appear only as anonymous IDs. Your own file never leaves your browser.
          </p>
          <p className="muted">
            v2 by Arjun Kadam, from a 2nd-semester assignment ·{' '}
            <a className="link" href="https://github.com/arjunkadampatil/campus-network-graph" rel="noopener" target="_blank">
              Source on GitHub
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
