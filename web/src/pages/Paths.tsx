import { useEffect, useMemo, useState } from 'react';
import { Bars, ChartCard, num, pct, Stat } from '../components/charts';
import { useGraph } from '../components/network';
import NetworkCanvas, { type Highlight } from '../components/NetworkCanvas';
import { PageHeader, Segmented } from '../components/ui';
import { bfsDistances, bfsPath, eraseLoops, randomWalk, rng, undirected } from '../lib/graph';
import { results } from '../lib/results';
import { useTitle } from '../lib/useTitle';


const { walks } = results;
type Speed = 'slow' | 'fast' | 'instant';
const DELAY: Record<Speed, number> = { slow: 220, fast: 45, instant: 0 };

/** A path as IDs, shortened in the middle when long. */
const chain = (path: number[], ids: string[]) =>
  (path.length > 7 ? [...path.slice(0, 3).map((i) => ids[i]), '…', ...path.slice(-3).map((i) => ids[i])] : path.map((i) => ids[i])).join(' → ');

const binLabels = (edges: number[]) => edges.slice(0, -1).map((e, i) => `${num(e)}–${num(edges[i + 1])}`);

export default function Paths() {
  useTitle('Path finder');
  const { graph, error } = useGraph();
  const adjacency = useMemo(() => (graph ? undirected(graph.nodes.length, graph.edges) : []), [graph]);
  const [source, setSource] = useState(0);
  const [target, setTarget] = useState<number | null>(null);
  const [seed, setSeed] = useState(1);
  const [speed, setSpeed] = useState<Speed>('fast');
  const [progress, setProgress] = useState<{ walk: number[] | null; shown: number }>({ walk: null, shown: 0 });

  // Default target: the first student not directly linked to the source, so the path is not trivial.
  const defaultTarget = useMemo(() => {
    if (!graph) return 0;
    const far = Array.from(bfsDistances(adjacency, source)).findIndex((v, i) => i !== source && v >= 2);
    return far === -1 ? (source + 1) % graph.nodes.length : far;
  }, [graph, adjacency, source]);
  const t = target ?? defaultTarget;
  const shortest = useMemo(() => (graph ? bfsPath(adjacency, source, t) : null), [graph, adjacency, source, t]);
  const walk = useMemo(() => (graph ? randomWalk(adjacency, source, t, rng(seed)) : null), [graph, adjacency, source, t, seed]);
  const erased = useMemo(() => (walk ? eraseLoops(walk) : null), [walk]);

  const instant = speed === 'instant' || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const shown = !walk ? 0 : instant ? walk.length : progress.walk === walk ? progress.shown : 1;
  useEffect(() => {
    if (!walk || instant) return;
    const id = window.setInterval(
      () =>
        setProgress((p) => {
          const s = p.walk === walk ? p.shown : 1;
          if (s >= walk.length) {
            window.clearInterval(id);
            return p;
          }
          return { walk, shown: s + 1 };
        }),
      DELAY[speed],
    );
    return () => window.clearInterval(id);
  }, [walk, speed, instant]);

  const done = walk !== null && shown >= walk.length;
  const trail = walk?.slice(0, shown);
  const highlight = useMemo<Highlight | undefined>(() => {
    if (!shortest) return undefined;
    const nodes = new Set([...shortest, ...(trail ?? [])]);
    return { nodes, path: shortest, pathColor: 'var(--bfs)', trail: done && erased ? erased : trail, trailColor: 'var(--walk)' };
  }, [shortest, trail, done, erased]);
  const ids = graph?.nodes.map((n) => n.id) ?? [];
  const hops = shortest ? shortest.length - 1 : 0;
  const steps = walk ? walk.length - 1 : 0;
  const erasedHops = erased ? erased.length - 1 : 0;

  function randomPair() {
    if (!graph) return;
    const r = Math.random;
    const s = Math.floor(r() * graph.nodes.length);
    let e = Math.floor(r() * (graph.nodes.length - 1));
    if (e >= s) e++;
    setSource(s);
    setTarget(e);
    setSeed((x) => x + 1);
  }

  return (
    <>
      <PageHeader
        title="Path finder"
        description="Pick two students. Breadth-first search finds the shortest chain of links between them. A random walk wanders from one link to the next until it stumbles on the target, which is how v1 of this project searched. Erasing the walk’s loops turns it into a path, but rarely the shortest one."
      />
      <div className="card mb-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1">
          <span>From</span>
          <select className="field w-28" value={source} disabled={!graph} onChange={(e) => {
              const s = +e.target.value;
              setSource(s);
              if (s === t) setTarget(null);
              setSeed((x) => x + 1);
            }}>
            {ids.map((id, i) => <option key={id} value={i}>{id}</option>)}
          </select>
        </label>
        <label className="grid gap-1">
          <span>To</span>
          <select className="field w-28" value={t} disabled={!graph} onChange={(e) => { setTarget(+e.target.value); setSeed((x) => x + 1); }}>
            {ids.map((id, i) => <option key={id} value={i} disabled={i === source}>{id}</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-primary" disabled={!graph} onClick={() => setSeed((x) => x + 1)}>
          Walk again
        </button>
        <button type="button" className="btn btn-ghost" disabled={!graph} onClick={randomPair}>
          Random pair
        </button>
        <Segmented<Speed>
          name="speed"
          label="Speed"
          value={speed}
          options={[
            { value: 'slow', label: 'Slow' },
            { value: 'fast', label: 'Fast' },
            { value: 'instant', label: 'Instant' },
          ]}
          onChange={setSpeed}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <section className="card min-w-0" aria-labelledby="paths-graph-title">
          <h2 id="paths-graph-title" className="sr-only">
            The two paths on the network
          </h2>
          {graph ? (
            <NetworkCanvas
              graph={graph}
              adjacency={adjacency}
              selected={null}
              colorOf={() => 'var(--series-other)'}
              highlight={highlight}
              height={460}
              label={`Network with the shortest path from ${ids[source]} to ${ids[t]} and a random walk between them.`}
            />
          ) : (
            <div className="grid h-[460px] place-items-center rounded-card bg-slate-50 text-sm dark:bg-slate-950">{error ?? 'Loading the network…'}</div>
          )}
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <li className="flex items-center gap-1.5">
              <span className="h-1 w-5 rounded" style={{ background: 'var(--bfs)' }} aria-hidden="true" />
              Shortest path (BFS)
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-1 w-5 rounded opacity-60" style={{ background: 'var(--walk)' }} aria-hidden="true" />
              Random walk, then its loop-erased path once it arrives
            </li>
          </ul>
        </section>

        <aside className="card" aria-labelledby="paths-result-title">
          <h2 id="paths-result-title" className="text-base font-bold tracking-tight">
            {graph ? `${ids[source]} → ${ids[t]}` : 'Result'}
          </h2>
          <dl className="mt-2 min-h-64 space-y-3 text-sm">
            <div>
              <dt className="muted">Shortest path (BFS)</dt>
              <dd className="num font-semibold">{shortest ? `${hops} ${hops === 1 ? 'link' : 'links'}: ${chain(shortest, ids)}` : graph ? 'No path between these two students.' : 'Loading…'}</dd>
            </div>
            <div aria-live="polite">
              <dt className="muted">Random walk</dt>
              <dd className="num font-semibold">
                {!walk ? '–' : done ? `${steps} steps` : `step ${shown - 1} of ${steps}…`}
                {done && hops > 0 && <span className="muted ml-1 text-xs font-normal">({num(steps / hops)}× the shortest path)</span>}
              </dd>
            </div>
            <div>
              <dt className="muted">After erasing loops</dt>
              <dd className="num font-semibold">
                {done && erased ? `${erasedHops} ${erasedHops === 1 ? 'link' : 'links'}: ${chain(erased, ids)}` : '…'}
                <span className="muted block text-xs font-normal">{done && erased ? (erasedHops === hops ? 'As short as the BFS path.' : `${erasedHops - hops} more than the shortest.`) : 'Shown when the walk reaches its target.'}</span>
              </dd>
            </div>
          </dl>
        </aside>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-bold tracking-tight">Every pair of students, not just one</h2>
      <p className="muted mb-4 max-w-3xl text-sm">
        The analysis ran one random walk for each of the {num(walks.pairs)} ordered pairs of students and compared it with the BFS distance. The raw walk took a median of{' '}
        {num(walks.raw_ratio.median)}× as many steps as the shortest path. Loop erasure cut that to a median of {num(walks.erased_ratio.median)}×, and only {pct(walks.erased_is_shortest_share)} of erased walks were as short as the shortest path. BFS is exact and costs one visit per student; a random walk is neither short nor cheap.
      </p>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Pairs" value={num(walks.pairs)} note="every ordered pair" />
        <Stat label="Raw walk ÷ shortest" value={`${num(walks.raw_ratio.median)}×`} note={`median; middle half ${num(walks.raw_ratio.p25)}–${num(walks.raw_ratio.p75)}×`} />
        <Stat label="Erased ÷ shortest" value={`${num(walks.erased_ratio.median)}×`} note={`median; middle half ${num(walks.erased_ratio.p25)}–${num(walks.erased_ratio.p75)}×`} />
        <Stat label="Erased = shortest" value={pct(walks.erased_is_shortest_share)} note="of pairs" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <HistCard title="Raw walk length ÷ shortest path" hist={walks.raw_ratio_hist} color="var(--series-2)" />
        <HistCard title="Loop-erased length ÷ shortest path" hist={walks.erased_ratio_hist} color="var(--series-1)" />
      </div>
    </>
  );
}

function HistCard({ title, hist, color }: { title: string; hist: { edges: number[]; counts: number[] }; color: string }) {
  const labels = binLabels(hist.edges);
  return (
    <ChartCard
      title={title}
      description="Number of student pairs in each ratio band."
      table={
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Ratio</th>
              <th scope="col" className="text-right">Pairs</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((l, i) => (
              <tr key={l}>
                <td>{l}</td>
                <td className="num text-right">{num(hist.counts[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      <Bars labels={labels} series={[{ name: 'Pairs', color, values: hist.counts }]} xLabel="Length ÷ shortest path" yLabel="Pairs" label={`${title}: histogram over ${labels.length} bands.`} />
    </ChartCard>
  );
}
