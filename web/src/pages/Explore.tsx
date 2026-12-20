import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { num } from '../components/charts';
import { CommunityLegend, useGraph } from '../components/network';
import NetworkCanvas from '../components/NetworkCanvas';
import { PageHeader, Segmented } from '../components/ui';
import { undirected } from '../lib/graph';
import { communityColor, results, type GraphData } from '../lib/results';
import { useTitle } from '../lib/useTitle';

export default function Explore() {
  useTitle('Explore the student network');
  const { graph, error } = useGraph();
  const [params, setParams] = useSearchParams();
  const [edges, setEdges] = useState<'selected' | 'all'>('selected');
  const [query, setQuery] = useState(params.get('id') ?? '');
  const adjacency = useMemo(() => (graph ? undirected(graph.nodes.length, graph.edges) : []), [graph]);
  const index = useMemo(() => new Map(graph?.nodes.map((n, i) => [n.id, i]) ?? []), [graph]);
  const selected = index.get(params.get('id') ?? '') ?? null;
  const select = (i: number | null) => {
    const next = new URLSearchParams(params);
    if (i === null) next.delete('id');
    else next.set('id', graph!.nodes[i].id);
    setParams(next, { replace: true });
    setQuery(i === null ? '' : graph!.nodes[i].id);
  };
  const ranks = useMemo(() => {
    if (!graph) return null;
    const rank = (key: 'pr' | 'btw' | 'clo') => {
      const order = graph.nodes.map((_, i) => i).sort((a, b) => graph.nodes[b][key] - graph.nodes[a][key]);
      const r = new Array<number>(order.length);
      order.forEach((i, k) => (r[i] = k + 1));
      return r;
    };
    return { pr: rank('pr'), btw: rank('btw'), clo: rank('clo') };
  }, [graph]);
  const mutual = useMemo(() => {
    if (!graph) return [];
    const set = new Set(graph.edges.map(([a, b]) => a * 100000 + b));
    return graph.nodes.map((_, i) => graph.edges.filter(([a, b]) => a === i && set.has(b * 100000 + a)).length);
  }, [graph]);

  return (
    <>
      <PageHeader
        title="Explore the student network"
        description={`Each dot is one of the ${results.overview.students} students, shown only by an anonymous ID. Size shows PageRank, colour shows the community Louvain found. Click a student, or search for an ID, to see their numbers.`}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <section className="card min-w-0" aria-labelledby="graph-title">
          <h2 id="graph-title" className="sr-only">
            Network drawing
          </h2>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const i = index.get(query.trim().toUpperCase());
                if (i !== undefined) select(i);
              }}
            >
              <label className="grid gap-1">
                <span>Find a student</span>
                <input className="field w-32 uppercase" list="student-ids" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="S001" disabled={!graph} />
              </label>
              <datalist id="student-ids">{graph?.nodes.map((n) => <option key={n.id} value={n.id} />)}</datalist>
              <button className="btn btn-ghost" disabled={!graph}>
                Show
              </button>
            </form>
            <Segmented<'selected' | 'all'>
              name="edges"
              label="Links"
              value={edges}
              options={[
                { value: 'selected', label: 'Selected' },
                { value: 'all', label: 'All' },
              ]}
              onChange={setEdges}
            />
          </div>
          {query && graph && index.get(query.trim().toUpperCase()) === undefined && query.length >= 4 && (
            <p role="alert" className="mb-2 text-sm text-red-700 dark:text-red-300">
              No student has the ID {query.toUpperCase()}. IDs run from S001 to S{String(graph.nodes.length).padStart(3, '0')}.
            </p>
          )}
          {graph ? (
            <NetworkCanvas
              graph={graph}
              adjacency={adjacency}
              selected={selected}
              onSelect={select}
              colorOf={(i) => communityColor(graph.nodes[i].c)}
              edges={edges}
              label={`Force-directed drawing of ${graph.nodes.length} students and ${num(results.overview.student_pairs_linked)} links between them, coloured by community.`}
            />
          ) : (
            <div className="grid h-[520px] place-items-center rounded-card bg-slate-50 text-sm dark:bg-slate-950">{error ?? 'Loading the network…'}</div>
          )}
          <div className="mt-3">
            <CommunityLegend />
          </div>
        </section>

        <aside className="card" aria-live="polite" aria-labelledby="details-title">
          <h2 id="details-title" className="text-base font-bold tracking-tight">
            {selected === null || !graph ? 'Student details' : graph.nodes[selected].id}
          </h2>
          {selected === null || !graph || !ranks ? (
            <p className="muted mt-2 text-sm">Click a dot or search for an ID. The network is so dense that most students are linked to most others, so each student’s own links are drawn when you select them.</p>
          ) : (
            <Details graph={graph} i={selected} ranks={ranks} mutual={mutual[selected]} onClear={() => select(null)} />
          )}
        </aside>
      </div>
      {graph && ranks && <NodeTable graph={graph} ranks={ranks} onSelect={select} />}
    </>
  );
}

function Details({ graph, i, ranks, mutual, onClear }: { graph: GraphData; i: number; ranks: { pr: number[]; btw: number[]; clo: number[] }; mutual: number; onClear: () => void }) {
  const n = graph.nodes[i];
  const total = graph.nodes.length;
  const rows: [string, string, string?][] = [
    ['Community', `${n.c + 1}`],
    ['Listed by', `${n.in} classmates`],
    ['Lists', `${n.out} classmates`],
    ['Mutual', `${mutual} classmates`],
    ['PageRank', n.pr.toFixed(4), `rank ${ranks.pr[i]} of ${total}`],
    ['Betweenness', n.btw.toFixed(4), `rank ${ranks.btw[i]} of ${total}`],
    ['Closeness', n.clo.toFixed(3), `rank ${ranks.clo[i]} of ${total}`],
    ['Clustering', n.cc.toFixed(3)],
    ['k-core', String(n.core)],
  ];
  return (
    <>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
        {rows.map(([k, v, note]) => (
          <div key={k} className="contents">
            <dt className="muted">{k}</dt>
            <dd className="num font-semibold">
              {v}
              {note && <span className="muted ml-1 text-xs font-normal">({note})</span>}
            </dd>
          </div>
        ))}
      </dl>
      <button type="button" className="link mt-3 text-sm" onClick={onClear}>
        Clear selection
      </button>
    </>
  );
}

function NodeTable({ graph, ranks, onSelect }: { graph: GraphData; ranks: { pr: number[] }; onSelect: (i: number) => void }) {
  const order = graph.nodes.map((_, i) => i).sort((a, b) => ranks.pr[a] - ranks.pr[b]);
  return (
    <details className="card mt-4">
      <summary className="link cursor-pointer text-sm">All {graph.nodes.length} students as a table</summary>
      <div className="mt-3 max-h-96 overflow-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">ID</th>
              <th scope="col">Community</th>
              <th scope="col" className="text-right">PageRank</th>
              <th scope="col" className="text-right">Betweenness</th>
              <th scope="col" className="text-right">Listed by</th>
              <th scope="col" className="text-right">Lists</th>
              <th scope="col" className="text-right">k-core</th>
            </tr>
          </thead>
          <tbody>
            {order.map((i) => {
              const n = graph.nodes[i];
              return (
                <tr key={n.id}>
                  <th scope="row">
                    <button type="button" className="link" onClick={() => onSelect(i)}>
                      {n.id}
                    </button>
                  </th>
                  <td>{n.c + 1}</td>
                  <td className="num text-right">{n.pr.toFixed(4)}</td>
                  <td className="num text-right">{n.btw.toFixed(4)}</td>
                  <td className="num text-right">{n.in}</td>
                  <td className="num text-right">{n.out}</td>
                  <td className="num text-right">{n.core}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
