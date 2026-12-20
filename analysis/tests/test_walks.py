import random

import networkx as nx
import pytest

from cng.walks import bfs_distances, bfs_path, erase_loops, random_walk, shortcut


def adj_of(G):
    return {u: sorted(G[u]) for u in G}


GRAPHS = [
    nx.gnp_random_graph(60, 0.05, seed=1),
    nx.gnp_random_graph(40, 0.5, seed=2),
    nx.barabasi_albert_graph(80, 2, seed=3),
    nx.watts_strogatz_graph(50, 4, 0.1, seed=4),
    nx.path_graph(10),
    nx.star_graph(12),
]


@pytest.mark.parametrize("G", GRAPHS)
def test_bfs_matches_networkx(G):
    adj = adj_of(G)
    for s in G:
        assert bfs_distances(adj, s) == dict(nx.single_source_shortest_path_length(G, s))


@pytest.mark.parametrize("G", GRAPHS)
def test_bfs_path_is_a_shortest_path(G):
    adj = adj_of(G)
    rng = random.Random(0)
    nodes = list(G)
    for _ in range(100):
        s, t = rng.choice(nodes), rng.choice(nodes)
        path = bfs_path(adj, s, t)
        if not nx.has_path(G, s, t):
            assert path is None
            continue
        assert path[0] == s and path[-1] == t
        assert all(G.has_edge(a, b) for a, b in zip(path, path[1:]))
        assert len(path) - 1 == nx.shortest_path_length(G, s, t)


def test_unreachable_and_trivial():
    adj = {0: [1], 1: [0], 2: []}
    assert bfs_path(adj, 0, 2) is None
    assert bfs_path(adj, 2, 2) == [2]
    assert random_walk(adj, 2, 0, random.Random(0)) is None


@pytest.mark.parametrize("G", GRAPHS[:4])
def test_random_walk_and_loop_erasure(G):
    G = G.subgraph(max(nx.connected_components(G), key=len))
    adj = adj_of(G)
    rng = random.Random(5)
    nodes = sorted(G)
    for _ in range(50):
        s, t = rng.choice(nodes), rng.choice(nodes)
        walk = random_walk(adj, s, t, rng)
        assert walk[0] == s and walk[-1] == t
        assert all(G.has_edge(a, b) for a, b in zip(walk, walk[1:]))
        erased = erase_loops(walk)
        assert erased[0] == s and erased[-1] == t
        assert len(set(erased)) == len(erased)
        assert all(G.has_edge(a, b) for a, b in zip(erased, erased[1:]))
        assert len(erased) - 1 >= nx.shortest_path_length(G, s, t)
        short = shortcut(erased, adj)
        assert short[0] == s and short[-1] == t and len(short) <= len(erased)


def v1_prune(path):
    """The pruning function from the 2nd-semester notebook, unchanged."""
    seen = {}
    pruned = []
    for node in path:
        if node in seen:
            index = seen[node]
            pruned = pruned[: index + 1]
            seen = {n: i for i, n in enumerate(pruned)}
        else:
            seen[node] = len(pruned)
            pruned.append(node)
    return pruned


def test_erase_loops_agrees_with_v1():
    G = nx.gnp_random_graph(30, 0.2, seed=9)
    adj = adj_of(G)
    rng = random.Random(1)
    for _ in range(200):
        walk = random_walk(adj, 0, rng.randrange(1, 30), rng)
        assert erase_loops(walk) == v1_prune(walk)


def test_erase_loops_examples():
    assert erase_loops("abcbd") == list("abd")
    assert erase_loops("abcab") == list("ab")
    assert erase_loops("a") == ["a"]
