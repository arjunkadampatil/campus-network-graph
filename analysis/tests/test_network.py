import itertools

import networkx as nx
import pytest

from cng import network as N


def anon_of(
    lists: dict[str, list[str]], rows: dict[str, int] | None = None, companies: dict[str, int] | None = None
) -> dict:
    """Synthetic anonymised data: {student: [targets]}."""
    edges = [[s, t, 1] for s, ts in lists.items() for t in ts]
    targets = {t for ts in lists.values() for t in ts}
    return {
        "students": list(lists),
        "edges": edges,
        "nodes": {t: [(rows or {}).get(t, 1), (companies or {}).get(t, 0)] for t in targets},
    }


LISTS = {
    "S001": ["S002", "S003", "M00001", "M00002"],
    "S002": ["S001", "M00001", "M00003"],
    "S003": ["S002", "M00004"],
    "S004": ["M00004", "M00005"],
}


def test_build_and_reciprocity():
    g = N.build(anon_of(LISTS))
    assert sorted(g.directed.edges) == [("S001", "S002"), ("S001", "S003"), ("S002", "S001"), ("S003", "S002")]
    r = N.reciprocity(g)
    assert r == {"directed_edges": 4, "linked_pairs": 3, "mutual_pairs": 1, "one_sided_pairs": 2, "reciprocity": 0.5}
    assert r["reciprocity"] == pytest.approx(nx.reciprocity(g.directed))
    assert N.reciprocity(g, exclude={"S003"})["reciprocity"] == 1.0
    assert g.undirected.number_of_edges() == 3
    assert g.full.number_of_nodes() == 9


def test_collisions_lower_bound():
    g = N.build(anon_of(LISTS, rows={"M00001": 3, "M00004": 2}, companies={"M00002": 2}))
    c = N.collisions(g)
    assert c["other_nodes"] == 5
    assert c["proven_nodes"] == 2
    assert c["hidden_people_lower_bound"] == 3
    assert c["people_lower_bound"] == 8
    assert c["multi_company_nodes"] == 1
    assert c["edges_on_proven_nodes"] == 4


def test_full_graph_distances_match_networkx():
    import random

    rng = random.Random(3)
    lists = {}
    students = [f"S{i:03d}" for i in range(1, 16)]
    for s in students:
        lists[s] = rng.sample(students, 3) + [f"M{rng.randrange(1, 60):05d}" for _ in range(8)]
        lists[s] = [t for t in dict.fromkeys(lists[s]) if t != s]
    g = N.build(anon_of(lists))
    got = N.full_graph_distances(g)
    F = N.largest_component(g.full)
    assert got["nodes"] == F.number_of_nodes()
    assert got["mean_distance"] == pytest.approx(nx.average_shortest_path_length(F))
    assert got["diameter"] == nx.diameter(F)


def test_ccdf():
    assert N.ccdf([1, 1, 2, 4]) == [[1, 1.0], [2, 0.5], [4, 0.25]]


@pytest.mark.parametrize("G", [nx.gnp_random_graph(40, 0.1, seed=1), nx.gnp_random_graph(30, 0.85, seed=2)])
def test_random_reference_preserves_degrees(G):
    G = N.largest_component(G)
    R = N.random_reference(G, seed=4)
    assert dict(R.degree()) == dict(G.degree())
    assert nx.is_connected(R)
    assert set(map(frozenset, R.edges)) != set(map(frozenset, G.edges))


def test_small_world_on_a_ring_lattice_with_shortcuts():
    G = nx.connected_watts_strogatz_graph(60, 6, 0.05, seed=1)
    sw = N.small_world(G, refs=8, lattice_refs=4, workers=2)
    assert sw["sigma"] > 1.5
    assert sw["sigma_ci"][0] <= sw["sigma"] <= sw["sigma_ci"][1]
    assert sw["C_z"] > 3


def test_communities_find_two_cliques():
    G = nx.disjoint_union(nx.complete_graph(8), nx.complete_graph(8))
    G.add_edge(0, 8)
    c = N.communities(G, seeds=3)
    assert c["count"] == 2 and sorted(c["sizes"]) == [8, 8]
    assert c["modularity"] == pytest.approx(nx.community.modularity(G, [set(range(8)), set(range(8, 16))]))


def test_jaccard_overlap():
    g = N.build(anon_of({"S001": ["M00001", "M00002", "S002"], "S002": ["M00001", "M00003"], "S003": ["M00009"]}))
    o = N.jaccard_overlap(g)
    # S001-S002 share M00001 of {M00001, M00002, M00003} (each other excluded)
    assert o["linked"]["mean"] == pytest.approx(1 / 3)
    assert o["unlinked"]["max"] == 0.0


def test_walk_study_ratios_are_at_least_one():
    G = nx.connected_watts_strogatz_graph(30, 4, 0.2, seed=2)
    w = N.walk_study(G, seed=1)
    assert w["pairs"] == 30 * 29
    assert w["erased_ratio"]["min"] >= 1 and w["raw_ratio"]["min"] >= 1
    assert sum(c for _, c in w["shortest_hist"]) == w["pairs"]


def test_power_law_test_recognises_a_power_law():
    import numpy as np
    import powerlaw

    np.random.seed(1)  # p is uniform under the null, so pin the sample
    sample = np.floor(powerlaw.Power_Law(xmin=1, parameters=[2.5], discrete=True).generate_random(3000)).astype(int)
    r = N.power_law_test(list(sample), boots=10)
    assert 2.2 < r["alpha"] < 2.8
    assert r["gof_p"] > 0.05


def test_summary():
    s = N.summary([1, 2, 3, 4])
    assert (s["mean"], s["median"], s["min"], s["max"]) == (2.5, 2.5, 1, 4)
    assert N.summary([]) == {"n": 0}
    assert list(itertools.islice(s, 1)) == ["n"]
