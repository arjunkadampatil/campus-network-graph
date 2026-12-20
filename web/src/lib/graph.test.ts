import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bfsDistances, bfsPath, eraseLoops, randomWalk, rng, undirected } from './graph';

/** Distances by repeated relaxation (Bellman–Ford with unit weights): slow, obviously correct. */
function bruteDistances(n: number, edges: [number, number][], s: number): number[] {
  const d = new Array<number>(n).fill(Infinity);
  d[s] = 0;
  for (let round = 0; round < n; round++)
    for (const [a, b] of edges) {
      d[b] = Math.min(d[b], d[a] + 1);
      d[a] = Math.min(d[a], d[b] + 1);
    }
  return d.map((v) => (v === Infinity ? -1 : v));
}

const graphArb = fc.integer({ min: 1, max: 14 }).chain((n) =>
  fc.record({
    n: fc.constant(n),
    edges: fc.array(fc.tuple(fc.integer({ min: 0, max: n - 1 }), fc.integer({ min: 0, max: n - 1 })), { maxLength: 40 }),
    s: fc.integer({ min: 0, max: n - 1 }),
    t: fc.integer({ min: 0, max: n - 1 }),
  }),
);

describe('undirected', () => {
  it('symmetrises, drops self-loops and duplicates, sorts', () => {
    expect(undirected(4, [[0, 1], [1, 0], [2, 2], [3, 0], [0, 3]])).toEqual([[1, 3], [0], [], [0]]);
  });
});

describe('BFS', () => {
  it('matches brute-force distances on random graphs', () => {
    fc.assert(
      fc.property(graphArb, ({ n, edges, s }) => {
        const adj = undirected(n, edges as [number, number][]);
        const clean = edges.filter(([a, b]) => a !== b) as [number, number][];
        expect(Array.from(bfsDistances(adj, s))).toEqual(bruteDistances(n, clean, s));
      }),
    );
  });

  it('returns a valid shortest path, or null when unreachable', () => {
    fc.assert(
      fc.property(graphArb, ({ n, edges, s, t }) => {
        const adj = undirected(n, edges as [number, number][]);
        const d = bfsDistances(adj, s)[t];
        const path = bfsPath(adj, s, t);
        if (d === -1) {
          expect(path).toBeNull();
          return;
        }
        expect(path![0]).toBe(s);
        expect(path![path!.length - 1]).toBe(t);
        expect(path!.length - 1).toBe(d);
        path!.slice(1).forEach((v, i) => expect(adj[path![i]]).toContain(v));
      }),
    );
  });

  it('handles a path graph', () => {
    const adj = undirected(5, [[0, 1], [1, 2], [2, 3], [3, 4]]);
    expect(bfsPath(adj, 0, 4)).toEqual([0, 1, 2, 3, 4]);
    expect(bfsPath(adj, 2, 2)).toEqual([2]);
  });
});

describe('random walk', () => {
  it('is reproducible from a seed and walks along edges to the target', () => {
    const adj = undirected(6, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 3]]);
    const a = randomWalk(adj, 0, 4, rng(42))!;
    expect(randomWalk(adj, 0, 4, rng(42))).toEqual(a);
    expect(a[0]).toBe(0);
    expect(a[a.length - 1]).toBe(4);
    a.slice(1).forEach((v, i) => expect(adj[a[i]]).toContain(v));
  });

  it('gives up when the target is unreachable or the cap is hit', () => {
    expect(randomWalk(undirected(3, [[0, 1]]), 0, 2, rng(1), 500)).toBeNull();
    expect(randomWalk([[], []], 0, 1, rng(1))).toBeNull();
  });

  it('rng stays in [0, 1)', () => {
    const r = rng(7);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('eraseLoops', () => {
  it('cuts loops in the order they close', () => {
    expect(eraseLoops([0, 1, 2, 1, 3])).toEqual([0, 1, 3]);
    expect(eraseLoops([0, 1, 2, 0, 4, 5, 4, 6])).toEqual([0, 4, 6]);
    expect(eraseLoops(['a'])).toEqual(['a']);
  });

  it('erased walks are simple paths along edges with the same ends, no shorter than BFS', () => {
    fc.assert(
      fc.property(graphArb, fc.integer(), ({ n, edges, s, t }, seed) => {
        const adj = undirected(n, edges as [number, number][]);
        const walk = randomWalk(adj, s, t, rng(seed), 5000);
        if (!walk) return;
        const e = eraseLoops(walk);
        expect(new Set(e).size).toBe(e.length);
        expect(e[0]).toBe(s);
        expect(e[e.length - 1]).toBe(t);
        e.slice(1).forEach((v, i) => expect(adj[e[i]]).toContain(v));
        expect(e.length - 1).toBeGreaterThanOrEqual(bfsDistances(adj, s)[t]);
      }),
    );
  });
});
