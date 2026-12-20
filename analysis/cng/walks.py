"""Breadth-first search and random walks, written from scratch (v1's idea, done properly).

Graphs are plain adjacency mappings {node: iterable of neighbours}, undirected.
"""

from __future__ import annotations

import random
from collections import deque
from collections.abc import Hashable, Iterable, Mapping, Sequence

Node = Hashable
Adj = Mapping[Node, Sequence[Node]]


def bfs_distances(adj: Adj, source: Node) -> dict[Node, int]:
    """Hop distance from source to every reachable node."""
    dist = {source: 0}
    queue = deque([source])
    while queue:
        u = queue.popleft()
        for v in adj[u]:
            if v not in dist:
                dist[v] = dist[u] + 1
                queue.append(v)
    return dist


def bfs_path(adj: Adj, source: Node, target: Node) -> list[Node] | None:
    """One shortest path from source to target, or None if target is unreachable."""
    if source == target:
        return [source]
    parent: dict[Node, Node | None] = {source: None}
    queue = deque([source])
    while queue:
        u = queue.popleft()
        for v in adj[u]:
            if v in parent:
                continue
            parent[v] = u
            if v == target:
                path = [v]
                while parent[path[-1]] is not None:
                    path.append(parent[path[-1]])
                return path[::-1]
            queue.append(v)
    return None


def random_walk(
    adj: Adj, source: Node, target: Node, rng: random.Random, max_steps: int = 100_000
) -> list[Node] | None:
    """Walk to a uniformly random neighbour at each step until target is hit; None if max_steps runs out."""
    path = [source]
    u = source
    for _ in range(max_steps):
        if u == target:
            return path
        nbrs = adj[u]
        if not nbrs:
            return None
        u = nbrs[rng.randrange(len(nbrs))]
        path.append(u)
    return path if u == target else None


def erase_loops(path: Iterable[Node]) -> list[Node]:
    """Chronological loop erasure: whenever the walk returns to a node, cut the loop it just made.

    The result is a simple path with the same endpoints (a loop-erased random walk).
    """
    out: list[Node] = []
    index: dict[Node, int] = {}
    for v in path:
        if v in index:
            cut = index[v]
            for w in out[cut + 1 :]:
                del index[w]
            del out[cut + 1 :]
        else:
            index[v] = len(out)
            out.append(v)
    return out


def shortcut(path: Sequence[Node], adj: Adj) -> list[Node]:
    """Greedy shortcutting: from each node jump to the furthest later node on the path that is a neighbour."""
    pos = {v: i for i, v in enumerate(path)}
    out = [path[0]]
    i = 0
    while i < len(path) - 1:
        j = max((pos[v] for v in adj[path[i]] if v in pos and pos[v] > i), default=i + 1)
        out.append(path[j])
        i = j
    return out
