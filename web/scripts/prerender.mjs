// Writes each route's static HTML into dist/<route>/index.html (run after the client and SSR builds).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ROUTES = {
  '/': null,
  '/explore': 'Explore the student network',
  '/paths': 'Path finder: shortest path against a random walk',
  '/small-world': 'Is it a small world?',
  '/your-network': 'Analyse your own LinkedIn network',
  '/methods': 'Methods and limitations',
  '/about': 'About',
};

const { render } = await import(pathToFileURL('dist-ssr/entry-server.js').href);
const template = readFileSync('dist/index.html', 'utf8');
for (const [path, title] of Object.entries(ROUTES)) {
  let html = template.replace('<div id="root"></div>', `<div id="root" data-path="${path}">${render(path)}</div>`);
  if (title) html = html.replace(/<title>.*?<\/title>/, `<title>${title} · Campus Network Graph</title>`);
  const dir = path === '/' ? 'dist' : `dist${path}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/index.html`, html);
}
rmSync('dist-ssr', { recursive: true, force: true });
console.log(`prerendered ${Object.keys(ROUTES).length} routes`);
