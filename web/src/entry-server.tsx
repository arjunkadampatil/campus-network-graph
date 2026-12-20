import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { Shell } from './App';
import About from './pages/About';
import Explore from './pages/Explore';
import Methods from './pages/Methods';
import NotFound from './pages/NotFound';
import Overview from './pages/Overview';
import Paths from './pages/Paths';
import SmallWorld from './pages/SmallWorld';
import YourNetwork from './pages/YourNetwork';

export function render(path: string): string {
  return renderToString(
    <StaticRouter location={path}>
      <Shell pages={{ Overview, Explore, Paths, SmallWorld, YourNetwork, Methods, About, NotFound }} />
    </StaticRouter>,
  );
}
