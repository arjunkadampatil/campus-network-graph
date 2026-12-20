/** Force-directed drawing of the student network on a canvas (d3-force for the layout). */
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';
import { useEffect, useRef, useState } from 'react';
import type { GraphData } from '../lib/results';

interface SimNode extends SimulationNodeDatum {
  i: number;
  r: number;
}

export interface Highlight {
  nodes?: Set<number>;
  path?: number[]; // drawn as a thick polyline through these nodes
  pathColor?: string;
  trail?: number[];
  trailColor?: string;
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export default function NetworkCanvas({
  graph,
  adjacency,
  selected,
  onSelect,
  colorOf,
  edges = 'selected',
  highlight,
  label,
  height = 520,
}: {
  graph: GraphData;
  adjacency: number[][];
  selected: number | null;
  onSelect?: (i: number | null) => void;
  colorOf: (i: number) => string;
  edges?: 'all' | 'selected';
  highlight?: Highlight;
  label: string;
  height?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const nodes = useRef<SimNode[]>([]);
  const [tick, setTick] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const size = useRef({ w: 800, h: height });
  const view = useRef({ k: 1, x: 0, y: 0 });

  // Layout: start from the positions computed in the analysis, then let d3-force settle.
  useEffect(() => {
    const maxPr = Math.max(...graph.nodes.map((n) => n.pr));
    const sim: SimNode[] = graph.nodes.map((n, i) => ({ i, x: n.x * 300, y: n.y * 300, r: 3 + 9 * Math.sqrt(n.pr / maxPr) }));
    nodes.current = sim;
    const undirectedLinks = adjacency.flatMap((nbrs, a) => nbrs.filter((b) => b > a).map((b) => ({ source: a, target: b })));
    const simulation = forceSimulation(sim)
      .force('charge', forceManyBody().strength(-60))
      .force('link', forceLink(undirectedLinks).strength(0.01).distance(60))
      .force('collide', forceCollide<SimNode>((d) => d.r + 1.5))
      .force('x', forceX(0).strength(0.05))
      .force('y', forceY(0).strength(0.05))
      .alpha(0.6)
      .alphaDecay(0.05)
      .on('tick', () => setTick((t) => t + 1));
    return () => {
      simulation.stop();
    };
  }, [graph, adjacency]);

  // Fit to the container.
  useEffect(() => {
    const el = canvas.current!;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      size.current = { w, h: height };
      el.width = Math.round(w * devicePixelRatio);
      el.height = Math.round(height * devicePixelRatio);
      setTick((t) => t + 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [height]);

  // Draw.
  useEffect(() => {
    const el = canvas.current;
    if (!el || !nodes.current.length) return;
    const ctx = el.getContext('2d')!;
    const { w, h } = size.current;
    const ns = nodes.current;
    const xs = ns.map((n) => n.x!);
    const ys = ns.map((n) => n.y!);
    const pad = 16;
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.min((w - 2 * pad) / (x1 - x0 || 1), (h - 2 * pad) / (y1 - y0 || 1));
    view.current = { k, x: pad + (w - 2 * pad - (x1 - x0) * k) / 2 - x0 * k, y: pad + (h - 2 * pad - (y1 - y0) * k) / 2 - y0 * k };
    const X = (n: SimNode) => view.current.x + n.x! * k;
    const Y = (n: SimNode) => view.current.y + n.y! * k;
    const ink = css('--color-slate-400') || '#94a3b8';
    const dark = document.documentElement.classList.contains('dark');

    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    const focus = hover ?? selected;
    if (edges === 'all') {
      ctx.strokeStyle = dark ? 'rgba(148,163,184,0.05)' : 'rgba(71,85,105,0.045)';
      ctx.beginPath();
      adjacency.forEach((nbrs, a) =>
        nbrs.forEach((b) => {
          if (b > a) {
            ctx.moveTo(X(ns[a]), Y(ns[a]));
            ctx.lineTo(X(ns[b]), Y(ns[b]));
          }
        }),
      );
      ctx.stroke();
    }
    if (focus !== null && !highlight?.path) {
      ctx.strokeStyle = dark ? 'rgba(165,180,252,0.35)' : 'rgba(79,70,229,0.25)';
      ctx.beginPath();
      for (const b of adjacency[focus]) {
        ctx.moveTo(X(ns[focus]), Y(ns[focus]));
        ctx.lineTo(X(ns[b]), Y(ns[b]));
      }
      ctx.stroke();
    }
    const drawPath = (path: number[], color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      path.forEach((i, j) => (j ? ctx.lineTo(X(ns[i]), Y(ns[i])) : ctx.moveTo(X(ns[i]), Y(ns[i]))));
      ctx.stroke();
      ctx.lineWidth = 1;
    };
    if (highlight?.trail && highlight.trail.length > 1) {
      ctx.globalAlpha = 0.75;
      drawPath(highlight.trail, resolve(highlight.trailColor ?? ink), 2.5);
      ctx.globalAlpha = 1;
    }
    if (highlight?.path && highlight.path.length > 1) drawPath(highlight.path, resolve(highlight.pathColor ?? 'var(--bfs)'), 4);

    const surface = dark ? '#0f172a' : '#ffffff';
    for (const n of ns) {
      const dim = highlight?.nodes && !highlight.nodes.has(n.i);
      ctx.globalAlpha = dim ? 0.25 : 1;
      ctx.beginPath();
      ctx.arc(X(n), Y(n), n.r, 0, 2 * Math.PI);
      ctx.fillStyle = resolve(colorOf(n.i));
      ctx.fill();
      ctx.strokeStyle = surface;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const i of [selected, hover, ...(highlight?.path ? [highlight.path[0], highlight.path[highlight.path.length - 1]] : [])]) {
      if (i === null || i === undefined) continue;
      const n = ns[i];
      ctx.beginPath();
      ctx.arc(X(n), Y(n), n.r + 3, 0, 2 * Math.PI);
      ctx.strokeStyle = dark ? '#f8fafc' : '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = '600 12px Inter Variable, system-ui, sans-serif';
      ctx.fillStyle = dark ? '#f8fafc' : '#0f172a';
      ctx.fillText(graph.nodes[i].id, X(n) + n.r + 5, Y(n) - n.r - 2);
    }
  }, [tick, selected, hover, highlight, edges, adjacency, colorOf, graph]);

  function nodeAt(e: React.PointerEvent | React.MouseEvent): number | null {
    const box = canvas.current!.getBoundingClientRect();
    const px = e.clientX - box.left;
    const py = e.clientY - box.top;
    const { k, x, y } = view.current;
    let best: number | null = null;
    let bestD = 14;
    for (const n of nodes.current) {
      const d = Math.hypot(x + n.x! * k - px, y + n.y! * k - py) - n.r;
      if (d < bestD) {
        bestD = d;
        best = n.i;
      }
    }
    return best;
  }

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={label}
      className="block w-full cursor-pointer touch-manipulation rounded-card bg-slate-50 dark:bg-slate-950"
      style={{ height }}
      onPointerMove={(e) => setHover(nodeAt(e))}
      onPointerLeave={() => setHover(null)}
      onClick={(e) => onSelect?.(nodeAt(e))}
    />
  );
}

function resolve(color: string): string {
  const m = /^var\((--[\w-]+)\)$/.exec(color);
  return m ? css(m[1]) || '#64748b' : color;
}
