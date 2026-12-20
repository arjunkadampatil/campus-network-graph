"""Runs every analysis on the anonymised graph and writes the website data and results.md.

Input:  analysis/private/anon.json (from anonymise.py; IDs only, gitignored)
Output: web/src/data/results.json (bundled into the site), web/public/data/graph.json (fetched by
        the Explore and Path finder pages), analysis/results.md
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import networkx as nx
import numpy as np

from cng import network as N
from cng.report import write_report

ROOT = Path(__file__).resolve().parent.parent


def _round(x, nd=5):
    if isinstance(x, float):
        return round(x, nd)
    if isinstance(x, dict):
        return {str(k): _round(v, nd) for k, v in x.items() if not str(k).startswith("_")}
    if isinstance(x, (list, tuple)):
        return [_round(v, nd) for v in x]
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, (np.floating,)):
        return round(float(x), nd)
    return x


def log_sample(points: list[list[float]], keep: int = 80) -> list[list[float]]:
    """Thin a CCDF to about `keep` points spread evenly in log k, keeping both ends."""
    if len(points) <= keep:
        return points
    ks = np.array([p[0] for p in points], dtype=float)
    targets = np.logspace(np.log10(ks.min()), np.log10(ks.max()), keep)
    idx = sorted({int(np.abs(ks - t).argmin()) for t in targets} | {0, len(points) - 1})
    return [points[i] for i in idx]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--anon", type=Path, default=ROOT / "analysis" / "private" / "anon.json")
    parser.add_argument("--results", type=Path, default=ROOT / "web" / "src" / "data" / "results.json")
    parser.add_argument("--graph", type=Path, default=ROOT / "web" / "public" / "data" / "graph.json")
    parser.add_argument("--refs", type=int, default=100)
    parser.add_argument("--boots", type=int, default=100)
    args = parser.parse_args()
    t0 = time.time()
    anon = json.loads(args.anon.read_text(encoding="utf-8"))
    g = N.build(anon)
    D, U, F = g.directed, g.undirected, g.full
    H = N.largest_component(U)

    # Overview ------------------------------------------------------------------------------
    others = [v for v in F if not F.nodes[v]["student"]]
    overview = {
        "students": len(g.students),
        "students_found_as_connections": anon["students_found_as_connections"],
        "people": F.number_of_nodes(),
        "other_people": len(others),
        "full_edges": F.number_of_edges(),
        "student_directed_edges": D.number_of_edges(),
        "student_pairs_linked": U.number_of_edges(),
        "student_density": nx.density(U),
        "student_components": nx.number_connected_components(U),
        "student_weak_components": nx.number_weakly_connected_components(D),
        "student_strong_components": nx.number_strongly_connected_components(D),
        "full_components": nx.number_connected_components(F),
        "full_largest_component": len(max(nx.connected_components(F), key=len)),
        "v1": anon["v1"],
    }

    print(f"{time.time() - t0:5.0f}s loaded", flush=True)
    # Reciprocity and collisions ------------------------------------------------------------
    col = N.collisions(g)
    recip = N.reciprocity(g)
    recip_clean = N.reciprocity(g, exclude=set(col["_proven_students"]))

    # Degrees -------------------------------------------------------------------------------
    other_deg = [F.degree(v) for v in others]
    student_out = [F.degree(s) for s in g.students]
    degrees = {
        "other_people": {
            "summary": N.summary(other_deg),
            "ccdf": log_sample(N.ccdf(other_deg)),
            "listed_by_one": sum(d == 1 for d in other_deg) / len(other_deg),
        },
        # Export sizes are summarised, never listed per student.
        "export_size": N.summary(student_out),
        "student_in": {
            "summary": N.summary([d for _, d in D.in_degree()]),
            "ccdf": N.ccdf([d for _, d in D.in_degree()]),
        },
        "student_out": {
            "summary": N.summary([d for _, d in D.out_degree()]),
            "ccdf": N.ccdf([d for _, d in D.out_degree()]),
        },
        "power_law": N.power_law_test(other_deg, boots=args.boots),
    }

    print(f"{time.time() - t0:5.0f}s degrees and power-law fit", flush=True)
    # Centrality, clustering, cores, distances ----------------------------------------------
    pr = nx.pagerank(D, alpha=0.85)
    btw = nx.betweenness_centrality(U)
    clo = nx.closeness_centrality(U)
    clu = nx.clustering(U)
    core = nx.core_number(U)
    comm = N.communities(U)
    structure = {
        "clustering_avg": nx.average_clustering(U),
        "transitivity": nx.transitivity(U),
        "max_core": max(core.values()),
        "max_core_size": sum(1 for v in core.values() if v == max(core.values())),
        "core_hist": sorted(__import__("collections").Counter(core.values()).items()),
        "diameter": nx.diameter(H),
        "mean_distance": nx.average_shortest_path_length(H),
        "full_distances": N.full_graph_distances(g),
        "full_core_max": max(nx.core_number(F).values()),
        "pagerank": N.summary(list(pr.values())),
        "betweenness": N.summary(list(btw.values())),
        "closeness": N.summary(list(clo.values())),
        "top": {
            "pagerank": sorted(pr, key=lambda v: -pr[v])[:10],
            "betweenness": sorted(btw, key=lambda v: -btw[v])[:10],
        },
    }
    communities = {k: v for k, v in comm.items() if k != "label"}
    mutual_share_within = _within_share(U, comm["label"])

    print(f"{time.time() - t0:5.0f}s centrality and communities", flush=True)
    # Overlap, small world, walks ------------------------------------------------------------
    overlap = N.jaccard_overlap(g)
    sw = N.small_world(H, refs=args.refs)
    walks = N.walk_study(H)

    print(f"{time.time() - t0:5.0f}s overlap, small world and walks", flush=True)
    results = _round(
        {
            "generated": time.strftime("%Y-%m-%d"),
            "overview": overview,
            "quality": anon["quality"]
            | {"student_name_shared_by_two_students": anon["student_name_shared_by_two_students"]},
            "collisions": col,
            "reciprocity": recip,
            "reciprocity_without_colliding_names": recip_clean,
            "degrees": degrees,
            "structure": structure,
            "communities": communities | {"edges_within_share": mutual_share_within},
            "overlap": overlap,
            "small_world": sw,
            "walks": walks,
            "companies": {
                "min_people": 10,
                "rows_with_company": anon["rows_with_company"],
                "companies_total": anon["companies_total"],
                "top": anon["companies"][:25],
                "count_with_min_people": len(anon["companies"]),
            },
        }
    )

    pos = nx.spring_layout(U, seed=7, iterations=300)
    index = {v: i for i, v in enumerate(g.students)}
    graph = {
        "nodes": [
            {
                "id": v,
                "c": comm["label"][v],
                "pr": round(pr[v], 6),
                "btw": round(btw[v], 6),
                "clo": round(clo[v], 5),
                "cc": round(clu[v], 4),
                "core": core[v],
                "in": D.in_degree(v),
                "out": D.out_degree(v),
                "x": round(float(pos[v][0]), 4),
                "y": round(float(pos[v][1]), 4),
            }
            for v in g.students
        ],
        # directed "lists" edges as indices into nodes
        "edges": sorted([index[a], index[b]] for a, b in D.edges),
    }

    for path, data in ((args.results, results), (args.graph, graph)):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    write_report(results, ROOT / "analysis" / "results.md")
    print(f"done in {time.time() - t0:.0f}s")


def _within_share(G: nx.Graph, label: dict) -> float:
    return sum(label[a] == label[b] for a, b in G.edges) / G.number_of_edges()


if __name__ == "__main__":
    main()
