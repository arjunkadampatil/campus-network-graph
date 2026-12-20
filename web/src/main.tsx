import './index.css';
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';

const root = document.getElementById('root')!;
const app = (
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);

// The build prerenders each route with its default state; reuse it only for that exact page, since some pages read their state from the query string.
function start() {
  if (root.dataset.path === location.pathname && location.search === '') {
    hydrateRoot(root, app);
  } else {
    root.replaceChildren();
    createRoot(root).render(app);
  }
}

// The prerendered page is readable as it is: hydrate once it has painted, so loading the page chunks doesn't delay that paint.
function afterFirstPaint(run: () => void) {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    observer?.disconnect();
    run();
  };
  const observer = typeof PerformanceObserver === 'function' && PerformanceObserver.supportedEntryTypes?.includes('paint') ? new PerformanceObserver(go) : undefined;
  observer?.observe({ type: 'paint', buffered: true });
  setTimeout(go, observer ? 1000 : 0);
}

if (root.dataset.path) afterFirstPaint(start);
else start();
