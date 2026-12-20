"""Graph construction and metrics on the anonymised data (IDs only, no names)."""

from __future__ import annotations

import random
import statistics
from collections import Counter, defaultdict
from dataclasses import dataclass

import networkx as nx
import numpy as np

from .walks import bfs_distances, erase_loops, random_walk


@dataclass
class Graphs:
    students: list[str]
    directed: nx.DiGraph  # student -> student: "lists"
    undirected: nx.Graph  # student - student, either direction; attribute mutual
    full: nx.Graph  # students + everyone they list
    rows: dict[str, int]  # target node -> most rows with that name in one export
    companies_seen: dict[str, int]  # target node -> distinct companies seen next to the name


def build(anon: dict) -> Graphs:
    students = anon["students"]
    is_student = set(students)
    D = nx.DiGraph()
    D.add_nodes_from(students)
    F = nx.Graph()
    F.add_nodes_from(students, student=True)
    for s, t, _n in anon["edges"]:
        F.add_edge(s, t)
        if t in is_student:
            D.add_edge(s, t)
    for v in F:
        F.nodes[v].setdefault("student", False)
    U = nx.Graph()
    U.add_nodes_from(students)
    for a, b in D.edges:
        U.add_edge(a, b, mutual=D.has_edge(b, a))
    rows = {k: v[0] for k, v in anon["nodes"].items()}
    comp = {k: v[1] for k, v in anon["nodes"].items()}
    return Graphs(students, D, U, F, rows, comp)


def largest_component(G: nx.Graph) -> nx.Graph:
    return G.subgraph(max(nx.connected_components(G), key=len)).copy()


def summary(values: list[float]) -> dict:
    a = np.asarray(values, dtype=float)
    if a.size == 0:
        return {"n": 0}
    return {
        "n": int(a.size),
        "mean": float(a.mean()),
        "median": float(np.median(a)),
        "p25": float(np.percentile(a, 25)),
        "p75": float(np.percentile(a, 75)),
        "min": float(a.min()),
        "max": float(a.max()),
    }


# Reciprocity -----------------------------------------------------------------------------------


def reciprocity(g: Graphs, exclude: set[str] = frozenset()) -> dict:
    D = g.directed
    pairs = {frozenset(e) for e in D.edges if not (set(e) & exclude)}
    mutual = sum(1 for p in pairs if all(D.has_edge(a, b) for a, b in [tuple(p), tuple(p)[::-1]]))
    edges = sum(1 for e in D.edges if not (set(e) & exclude))
    return {
        "directed_edges": edges,
        "linked_pairs": len(pairs),
        "mutual_pairs": mutual,
        "one_sided_pairs": len(pairs) - mutual,
        "reciprocity": (2 * mutual / edges) if edges else 0.0,  # share of edges whose reverse exists (nx.reciprocity)
    }


# Name collisions -------------------------------------------------------------------------------


def collisions(g: Graphs) -> dict:
    """Two people with the same name become one node. Measure how often that provably happens.

    Lower bound: a name listed k >= 2 times in one export belongs to at least k different people
    (an export lists each connection once). Companies give a weaker, noisier signal: the same name
    next to two or more different companies may be two people, or one person who changed jobs.
    """
    F = g.full
    others = [v for v in F if not F.nodes[v]["student"]]
    proven = [v for v in others if g.rows.get(v, 1) >= 2]
    hidden = sum(g.rows[v] - 1 for v in proven)
    multi_company = [v for v in others if g.companies_seen.get(v, 0) >= 2]
    deg = {v: F.degree(v) for v in others}
    ranked = sorted(others, key=lambda v: -deg[v])
    hubs = {}
    for n in (100, 1000):
        top = ranked[:n]
        hubs[str(n)] = {
            "proven": sum(g.rows.get(v, 1) >= 2 for v in top) / n,
            "multi_company": sum(g.companies_seen.get(v, 0) >= 2 for v in top) / n,
        }
    edges_on_proven = sum(deg[v] for v in proven)
    proven_students = [s for s in g.students if g.rows.get(s, 1) >= 2]
    return {
        "other_nodes": len(others),
        "proven_nodes": len(proven),
        "proven_share": len(proven) / len(others),
        "hidden_people_lower_bound": hidden,
        "people_lower_bound": len(others) + hidden,
        "edges_on_proven_nodes": edges_on_proven,
        "edges_on_proven_share": edges_on_proven / sum(deg.values()),
        "multi_company_nodes": len(multi_company),
        "multi_company_share": len(multi_company) / len(others),
        "hubs": hubs,
        "overall_proven_share": len(proven) / len(others),
        "students_with_colliding_name": len(proven_students),
        "student_edges_to_colliding_names": sum(g.directed.in_degree(s) for s in proven_students),
        "_proven_students": proven_students,
    }


# Degree distributions --------------------------------------------------------------------------


def ccdf(values: list[int]) -> list[list[float]]:
    """Points (k, P(X >= k)) at every distinct k."""
    a = np.sort(np.asarray(values))
    ks, counts = np.unique(a, return_counts=True)
    tail = np.cumsum(counts[::-1])[::-1] / a.size
    return [[int(k), float(p)] for k, p in zip(ks, tail, strict=True)]


def power_law_test(values: list[int], boots: int = 100, seed: int = 1) -> dict:
    """Clauset, Shalizi and Newman: fit a discrete power law above x_min, then
    (1) a bootstrap goodness-of-fit p-value and (2) likelihood-ratio tests against alternatives."""
    import warnings

    import powerlaw

    data = np.asarray([v for v in values if v > 0])
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        fit = powerlaw.Fit(data, discrete=True, verbose=False)
        alpha, xmin, D = float(fit.power_law.alpha), int(fit.power_law.xmin), float(fit.power_law.D)
        tail = data[data >= xmin]
        comparisons = {}
        for alt in ("lognormal", "exponential", "truncated_power_law"):
            R, p = fit.distribution_compare("power_law", alt, normalized_ratio=True)
            comparisons[alt] = {"R": float(R), "p": float(p)}
        # Semi-parametric bootstrap (body resampled from the data, tail drawn from the fitted law).
        rng = np.random.default_rng(seed)
        np.random.seed(seed)  # powerlaw draws its synthetic tails from the global generator
        body = data[data < xmin]
        p_tail = tail.size / data.size
        worse = 0
        for _ in range(boots):
            n_tail = rng.binomial(data.size, p_tail)
            synthetic_tail = fit.power_law.generate_random(n_tail)
            synthetic = np.concatenate(
                [rng.choice(body, data.size - n_tail) if body.size else [], np.floor(synthetic_tail)]
            )
            sfit = powerlaw.Fit(synthetic[synthetic > 0], discrete=True, verbose=False)
            if sfit.power_law.D >= D:
                worse += 1
    return {
        "alpha": alpha,
        "xmin": xmin,
        "tail_size": int(tail.size),
        "ks_distance": D,
        "gof_p": worse / boots,
        "bootstraps": boots,
        "vs": comparisons,
    }


# Distances ------------------------------------------------------------------------------------


def full_graph_distances(g: Graphs) -> dict:
    """Exact diameter and mean distance of the full network without all-pairs BFS.

    Every non-student node is adjacent only to students (links among non-students are not in the
    data), so d(u, x) = 1 + min over u's student neighbours a of d(a, x). One BFS per student is
    enough, and nodes with the same set of student neighbours share a distance row.
    Uses the largest connected component.
    """
    F = largest_component(g.full)
    nodes = list(F)
    idx = {v: i for i, v in enumerate(nodes)}
    adj = {u: list(F[u]) for u in F}
    students = [v for v in nodes if F.nodes[v]["student"]]
    srow = {s: r for r, s in enumerate(students)}
    S = np.zeros((len(students), len(nodes)), dtype=np.int16)
    for s in students:
        for v, d in bfs_distances(adj, s).items():
            S[srow[s], idx[v]] = d
    total, pairs, diameter = 0, 0, 0
    for s in students:
        row = S[srow[s]]
        total += int(row.sum(dtype=np.int64))
        pairs += row.size - 1
        diameter = max(diameter, int(row.max()))
    groups = Counter(tuple(sorted(adj[v])) for v in nodes if not F.nodes[v]["student"])
    for nbrs, count in groups.items():
        row = S[srow[nbrs[0]]].copy()
        for a in nbrs[1:]:
            np.minimum(row, S[srow[a]], out=row)
        # each member: 1 + row to every other node; its own entry (2 in row + 1) is replaced by 0
        member_total = int(row.sum(dtype=np.int64)) + row.size - 2
        total += count * member_total
        pairs += count * (row.size - 1)
        diameter = max(diameter, int(row.max()) + 1)
    return {"nodes": len(nodes), "mean_distance": total / pairs, "diameter": diameter}


# Small world ----------------------------------------------------------------------------------


def _c_and_l(G: nx.Graph) -> tuple[float, float]:
    return nx.average_clustering(G), nx.average_shortest_path_length(G)


def random_reference(G: nx.Graph, seed: int, niter: int = 10) -> nx.Graph:
    """Degree-preserving random rewiring (Maslov-Sneppen double-edge swaps), niter swaps per edge.

    A dense graph is rewired through its complement: swapping edges of the complement keeps every
    complement degree n-1-k, hence every degree k, and far fewer swaps are rejected.
    """
    n, m = G.number_of_nodes(), G.number_of_edges()
    dense = m > n * (n - 1) / 4
    H = nx.complement(G) if dense else G.copy()
    swaps = niter * max(H.number_of_edges(), 1)
    if H.number_of_edges() >= 2:
        nx.double_edge_swap(H, nswap=swaps, max_tries=swaps * 100, seed=seed)
    R = nx.complement(H) if dense else H
    if not nx.is_connected(R):
        return random_reference(G, seed + 1_000_003, niter)
    return R


def _random_stats(args):
    G, seed, niter = args
    return _c_and_l(random_reference(G, seed, niter))


def _lattice_c(args):
    G, seed, niter = args
    return nx.average_clustering(nx.lattice_reference(G, niter=niter, connectivity=False, seed=seed))


def _z(x, refs):
    """z-score against the references; None when they do not vary (then z is undefined)."""
    sd = refs.std(ddof=1)
    return float((x - refs.mean()) / sd) if sd > 0 else None


def _ci(a):
    return [float(np.percentile(a, 2.5)), float(np.percentile(a, 97.5))]


def small_world(
    G: nx.Graph,
    refs: int = 100,
    lattice_refs: int = 20,
    seed: int = 0,
    niter: int = 10,
    lattice_niter: int = 5,
    workers: int | None = 6,
) -> dict:
    """Compare clustering C and mean path length L with degree-preserving reference graphs.

    Random references: double-edge swaps (degrees kept). Lattice references: swaps that only shorten
    distance around a ring, which raises clustering (Sporns and Zwi, as in NetworkX).
    sigma = (C / C_rand) / (L / L_rand)  (above 1 suggests a small world)
    omega = L_rand / L - C / C_latt      (near 0 small world, near -1 lattice-like, near +1 random-like)
    Confidence intervals: percentile bootstrap over the reference graphs.
    """
    from concurrent.futures import ProcessPoolExecutor

    with ProcessPoolExecutor(workers) as pool:
        rand = list(pool.map(_random_stats, [(G, seed + i, niter) for i in range(refs)]))
        latt = list(pool.map(_lattice_c, [(G, seed + 10_000 + i, lattice_niter) for i in range(lattice_refs)]))
    C, L = _c_and_l(G)
    Cr = np.array([c for c, _ in rand])
    Lr = np.array([length for _, length in rand])
    Cl = np.array(latt)

    def stats(Cr_s, Lr_s, Cl_s):
        sigma = (C / Cr_s.mean()) / (L / Lr_s.mean())
        omega = Lr_s.mean() / L - C / Cl_s.mean()
        return sigma, omega

    sigma, omega = stats(Cr, Lr, Cl)
    rng = np.random.default_rng(seed)
    boots = []
    for _ in range(5000):
        i = rng.integers(0, refs, refs)
        j = rng.integers(0, lattice_refs, lattice_refs)
        boots.append(stats(Cr[i], Lr[i], Cl[j]))
    boots = np.array(boots)
    return {
        "nodes": G.number_of_nodes(),
        "edges": G.number_of_edges(),
        "C": C,
        "L": L,
        "C_rand": {"mean": float(Cr.mean()), "sd": float(Cr.std(ddof=1)), "values": Cr.round(5).tolist()},
        "L_rand": {"mean": float(Lr.mean()), "sd": float(Lr.std(ddof=1)), "values": Lr.round(5).tolist()},
        "C_latt": {"mean": float(Cl.mean()), "sd": float(Cl.std(ddof=1)), "values": Cl.round(5).tolist()},
        "C_z": _z(C, Cr),
        "L_z": _z(L, Lr),
        "sigma": float(sigma),
        "sigma_ci": _ci(boots[:, 0]),
        "omega": float(omega),
        "omega_ci": _ci(boots[:, 1]),
        "density": nx.density(G),
        "references": refs,
        "lattice_references": lattice_refs,
        "niter": niter,
        "lattice_niter": lattice_niter,
    }


# Communities ----------------------------------------------------------------------------------


def communities(G: nx.Graph, seeds: int = 20) -> dict:
    """Louvain on the undirected student graph. Runs several seeds and keeps the best modularity."""
    runs = []
    for s in range(seeds):
        parts = nx.community.louvain_communities(G, seed=s)
        runs.append((nx.community.modularity(G, parts), parts))
    q_values = [q for q, _ in runs]
    best_q, best = max(runs, key=lambda r: r[0])
    best = sorted((sorted(c) for c in best), key=lambda c: (-len(c), c[0]))
    label = {v: i for i, c in enumerate(best) for v in c}
    # agreement between runs: share of node pairs on which two runs agree (Rand index vs the best run)
    nodes = list(G)

    def rand_index(parts):
        lab = {v: i for i, c in enumerate(parts) for v in c}
        agree = total = 0
        for i, u in enumerate(nodes):
            for w in nodes[i + 1 :]:
                total += 1
                agree += (lab[u] == lab[w]) == (label[u] == label[w])
        return agree / total

    return {
        "label": label,
        "count": len(best),
        "sizes": [len(c) for c in best],
        "modularity": best_q,
        "modularity_runs": {"min": min(q_values), "max": max(q_values), "mean": statistics.mean(q_values)},
        "count_runs": sorted(Counter(len(p) for _, p in runs).items()),
        "rand_index_vs_best": summary([rand_index(p) for _, p in runs]),
        "seeds": seeds,
    }


# Overlap --------------------------------------------------------------------------------------


def jaccard_overlap(g: Graphs) -> dict:
    """Overlap of connection lists between every pair of students: |A ∩ B| / |A ∪ B|."""
    F, U = g.full, g.undirected
    lists = {s: set(F[s]) - {s} for s in g.students}
    linked, unlinked = [], []
    for i, a in enumerate(g.students):
        for b in g.students[i + 1 :]:
            A, B = lists[a] - {b}, lists[b] - {a}
            union = len(A | B)
            j = len(A & B) / union if union else 0.0
            (linked if U.has_edge(a, b) else unlinked).append(j)
    from scipy.stats import mannwhitneyu

    test = mannwhitneyu(linked, unlinked, alternative="greater") if linked and unlinked else None
    hist_edges = np.linspace(0, max(linked + unlinked), 21)
    return {
        "all": summary(linked + unlinked),
        "linked": summary(linked),
        "unlinked": summary(unlinked),
        "mann_whitney_p": float(test.pvalue) if test else None,
        "hist": {
            "edges": hist_edges.round(4).tolist(),
            "linked": np.histogram(linked, hist_edges)[0].tolist(),
            "unlinked": np.histogram(unlinked, hist_edges)[0].tolist(),
        },
    }


# Random walks ---------------------------------------------------------------------------------


def walk_study(G: nx.Graph, seed: int = 7, max_steps: int = 100_000) -> dict:
    """One random walk for every ordered pair of students in G, against the BFS shortest path."""
    adj = {u: sorted(G[u]) for u in sorted(G)}
    rng = random.Random(seed)
    nodes = sorted(G)
    raw, erased, shortest, hit_shortest, failed = [], [], [], 0, 0
    by_distance: dict[int, list[float]] = defaultdict(list)
    for s in nodes:
        dist = bfs_distances(adj, s)
        for t in nodes:
            if t == s:
                continue
            path = random_walk(adj, s, t, rng, max_steps)
            if path is None:
                failed += 1
                continue
            d = dist[t]
            e = len(erase_loops(path)) - 1
            raw.append((len(path) - 1) / d)
            erased.append(e / d)
            shortest.append(d)
            hit_shortest += e == d
            by_distance[d].append(e / d)
    log_edges = np.unique(np.round(np.logspace(0, np.log10(max(raw)), 25), 3))
    return {
        "pairs": len(raw),
        "failed": failed,
        "max_steps": max_steps,
        "raw_ratio": summary(raw),
        "erased_ratio": summary(erased),
        "erased_is_shortest_share": hit_shortest / len(raw),
        "shortest_hist": sorted(Counter(shortest).items()),
        "erased_by_distance": {d: summary(v) for d, v in sorted(by_distance.items())},
        "raw_ratio_hist": {"edges": log_edges.tolist(), "counts": np.histogram(raw, log_edges)[0].tolist()},
        "erased_ratio_hist": {
            "edges": list(range(1, int(max(erased)) + 2)),
            "counts": np.histogram(erased, range(1, int(max(erased)) + 2))[0].tolist(),
        },
    }
