/** Graph algorithms used by the Explore and Path finder pages. Mirrors analysis/cng/walks.py. */

export type Adjacency = number[][];

/** Undirected adjacency lists (sorted) from directed "lists" edges given as node indices. */
export function undirected(n: number, edges: [number, number][]): Adjacency {
  const sets = Array.from({ length: n }, () => new Set<number>());
  for (const [a, b] of edges) {
    if (a === b) continue;
    sets[a].add(b);
    sets[b].add(a);
  }
  return sets.map((s) => [...s].sort((x, y) => x - y));
}

export function bfsDistances(adj: Adjacency, source: number): Int32Array {
  const dist = new Int32Array(adj.length).fill(-1);
  dist[source] = 0;
  const queue = [source];
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const v of adj[u]) {
      if (dist[v] === -1) {
        dist[v] = dist[u] + 1;
        queue.push(v);
      }
    }
  }
  return dist;
}

/** One shortest path from source to target (inclusive), or null if unreachable. */
export function bfsPath(adj: Adjacency, source: number, target: number): number[] | null {
  if (source === target) return [source];
  const parent = new Int32Array(adj.length).fill(-1);
  parent[source] = source;
  const queue = [source];
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const v of adj[u]) {
      if (parent[v] !== -1) continue;
      parent[v] = u;
      if (v === target) {
        const path = [v];
        while (path[path.length - 1] !== source) path.push(parent[path[path.length - 1]]);
        return path.reverse();
      }
      queue.push(v);
    }
  }
  return null;
}

/** Deterministic pseudo-random numbers in [0, 1) (mulberry32), so a walk can be replayed from its seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Steps to a uniformly random neighbour until target is hit; null if maxSteps runs out or a node has no neighbours. */
export function randomWalk(adj: Adjacency, source: number, target: number, random: () => number, maxSteps = 100_000): number[] | null {
  const path = [source];
  let u = source;
  for (let i = 0; i < maxSteps && u !== target; i++) {
    const nbrs = adj[u];
    if (nbrs.length === 0) return null;
    u = nbrs[Math.floor(random() * nbrs.length)];
    path.push(u);
  }
  return u === target ? path : null;
}

/** Chronological loop erasure: when the walk revisits a node, cut the loop it just closed. */
export function eraseLoops<T>(path: readonly T[]): T[] {
  const out: T[] = [];
  const index = new Map<T, number>();
  for (const v of path) {
    const at = index.get(v);
    if (at === undefined) {
      index.set(v, out.length);
      out.push(v);
    } else {
      for (const w of out.splice(at + 1)) index.delete(w);
    }
  }
  return out;
}
