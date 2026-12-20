/** Typed access to the analysis results (anonymised aggregates; written by analysis/analyse.py). */
import raw from '../data/results.json';

export interface Summary {
  n: number;
  mean: number;
  median: number;
  p25: number;
  p75: number;
  min: number;
  max: number;
}

export interface Results {
  generated: string;
  overview: {
    students: number;
    students_found_as_connections: number;
    people: number;
    other_people: number;
    full_edges: number;
    student_directed_edges: number;
    student_pairs_linked: number;
    student_density: number;
    student_components: number;
    student_weak_components: number;
    student_strong_components: number;
    full_components: number;
    full_largest_component: number;
    v1: { students: number; rows: number; unique_names: number };
  };
  quality: {
    rows: number;
    rows_with_symbols: number;
    rows_changed_by_normalisation: number;
    rows_ambiguous_student_name: number;
    rows_unusable: number;
    self_loops: number;
    naive_unique_names: number;
    normalised_unique_names: number;
    duplicate_rows_within_export: number;
    student_name_shared_by_two_students: number;
  };
  collisions: {
    other_nodes: number;
    proven_nodes: number;
    proven_share: number;
    hidden_people_lower_bound: number;
    people_lower_bound: number;
    edges_on_proven_nodes: number;
    edges_on_proven_share: number;
    multi_company_nodes: number;
    multi_company_share: number;
    hubs: Record<'100' | '1000', { proven: number; multi_company: number }>; // shares of the top n
    students_with_colliding_name: number;
    student_edges_to_colliding_names: number;
  };
  reciprocity: Reciprocity;
  reciprocity_without_colliding_names: Reciprocity;
  degrees: {
    other_people: { summary: Summary; ccdf: [number, number][]; listed_by_one: number }; // listed_by_one is a share
    export_size: Summary;
    student_in: { summary: Summary; ccdf: [number, number][] };
    student_out: { summary: Summary; ccdf: [number, number][] };
    power_law: {
      alpha: number;
      xmin: number;
      tail_size: number;
      ks_distance: number;
      gof_p: number;
      bootstraps: number;
      vs: Record<'lognormal' | 'exponential' | 'truncated_power_law', { R: number; p: number }>;
    };
  };
  structure: {
    clustering_avg: number;
    transitivity: number;
    max_core: number;
    max_core_size: number;
    core_hist: [number, number][];
    diameter: number;
    mean_distance: number;
    full_distances: { nodes: number; mean_distance: number; diameter: number };
    full_core_max: number;
    pagerank: Summary;
    betweenness: Summary;
    closeness: Summary;
    top: { pagerank: string[]; betweenness: string[] };
  };
  communities: {
    count: number;
    sizes: number[];
    modularity: number;
    modularity_runs: { min: number; max: number; mean: number };
    count_runs: [number, number][];
    rand_index_vs_best: Summary;
    seeds: number;
    edges_within_share: number;
  };
  overlap: {
    all: Summary;
    linked: Summary;
    unlinked: Summary;
    mann_whitney_p: number | null;
    hist: { edges: number[]; linked: number[]; unlinked: number[] };
  };
  small_world: {
    nodes: number;
    edges: number;
    C: number;
    L: number;
    C_rand: RefStats;
    L_rand: RefStats;
    C_latt: RefStats;
    C_z: number | null;
    L_z: number | null;
    sigma: number;
    sigma_ci: [number, number];
    omega: number;
    omega_ci: [number, number];
    density: number;
    references: number;
    lattice_references: number;
    niter: number;
    lattice_niter: number;
  };
  walks: {
    pairs: number;
    failed: number;
    max_steps: number;
    raw_ratio: Summary;
    erased_ratio: Summary;
    erased_is_shortest_share: number;
    shortest_hist: [number, number][];
    erased_by_distance: Record<string, Summary>;
    raw_ratio_hist: { edges: number[]; counts: number[] };
    erased_ratio_hist: { edges: number[]; counts: number[] };
  };
  companies: {
    min_people: number;
    rows_with_company: number;
    companies_total: number;
    top: [string, number][];
    count_with_min_people: number;
  };
}

export interface Reciprocity {
  directed_edges: number;
  linked_pairs: number;
  mutual_pairs: number;
  one_sided_pairs: number;
  reciprocity: number;
}

export interface RefStats {
  mean: number;
  sd: number;
  values: number[];
}

export const results = raw as unknown as Results;

/** Student graph for Explore and Path finder (fetched, not bundled). */
export interface GraphNode {
  id: string;
  c: number; // community
  pr: number; // PageRank
  btw: number; // betweenness
  clo: number; // closeness
  cc: number; // clustering coefficient
  core: number; // k-core number
  in: number; // classmates who list this student
  out: number; // classmates this student lists
  x: number;
  y: number;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: [number, number][]; // directed: a lists b
}

let cache: Promise<GraphData> | null = null;
export function loadGraph(): Promise<GraphData> {
  cache ??= fetch('/data/graph.json').then((r) => {
    if (!r.ok) throw new Error(`Could not load the network (HTTP ${r.status}).`);
    return r.json() as Promise<GraphData>;
  });
  return cache;
}

export const COMMUNITY_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)'];
export const communityColor = (c: number) => COMMUNITY_COLORS[c] ?? 'var(--series-other)';
