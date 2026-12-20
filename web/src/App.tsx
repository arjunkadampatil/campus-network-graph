import { lazy, Suspense, type ComponentType } from 'react';
import { Route, Routes } from 'react-router';
import Layout from './components/Layout';

export type PageName = 'Overview' | 'Explore' | 'Paths' | 'SmallWorld' | 'YourNetwork' | 'Methods' | 'About' | 'NotFound';
export type Pages = Record<PageName, ComponentType>;

const pages: Pages = {
  Overview: lazy(() => import('./pages/Overview')),
  Explore: lazy(() => import('./pages/Explore')),
  Paths: lazy(() => import('./pages/Paths')),
  SmallWorld: lazy(() => import('./pages/SmallWorld')),
  YourNetwork: lazy(() => import('./pages/YourNetwork')),
  Methods: lazy(() => import('./pages/Methods')),
  About: lazy(() => import('./pages/About')),
  NotFound: lazy(() => import('./pages/NotFound')),
};

/** The route tree, shared by the browser (lazy pages) and the build-time prerender (eager pages) so hydration matches. */
export function Shell({ pages: P }: { pages: Pages }) {
  return (
    <Layout>
      <Suspense fallback={<p className="muted text-sm">Loading…</p>}>
        <Routes>
          <Route path="/" element={<P.Overview />} />
          <Route path="/explore" element={<P.Explore />} />
          <Route path="/paths" element={<P.Paths />} />
          <Route path="/small-world" element={<P.SmallWorld />} />
          <Route path="/your-network" element={<P.YourNetwork />} />
          <Route path="/methods" element={<P.Methods />} />
          <Route path="/about" element={<P.About />} />
          <Route path="*" element={<P.NotFound />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}

export default function App() {
  return <Shell pages={pages} />;
}
