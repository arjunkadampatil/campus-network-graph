# Campus Network Graph

[![CI](https://github.com/arjunkadampatil/campus-network-graph/actions/workflows/ci.yml/badge.svg)](https://github.com/arjunkadampatil/campus-network-graph/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-4F46E5.svg)](LICENSE)

A network analysis of how a class of 126 university students is connected on LinkedIn. It is built from the connection exports my classmates shared for a second-semester assignment. Every person is replaced by an anonymous ID, the statistics are tested rather than eyeballed, and an interactive site lets you explore the network, race a random walk against BFS, and analyse your own LinkedIn export without uploading it.

**Live:** https://campus-network-arjunkadam.vercel.app

![Overview page with the key numbers and charts](docs/screenshots/overview.png)

## Findings

All numbers come from [`analysis/results.md`](analysis/results.md), which the analysis script writes.

| | |
| --- | --- |
| Network | 126 students and 28,292 other people (28,418 nodes); 100,324 links |
| Student graph | 12,656 directed links; 6,627 of 7,875 pairs linked (density 0.84); diameter 2 |
| Reciprocity | 95.3% of linked student pairs are mutual (6,029 mutual, 598 one-sided) |
| Clustering | 0.892 average (transitivity 0.879) |
| Average shortest path | 1.158 between students; 2.873 in the whole network (diameter 4) |
| Small world | σ = 1.0017 (95% CI 1.0016–1.0017), ω = −0.0001: uninformative, see below |
| Communities | Louvain finds 2, modularity 0.030: essentially no community structure |
| Name collisions | ≥ 806 nodes (2.8%) provably merge two or more people; they carry 17% of links and make up 43% of the top 100 hubs |
| Degree distribution | heavy-tailed, but the power law is rejected (bootstrap p < 0.01); lognormal fits better (R = −15.0) |
| Random walk vs BFS | a loop-erased random walk is a median 11× longer than the shortest path, and is shortest for only 1.8% of pairs |

What the numbers mean:

- **The class is nearly a complete graph.** In a first-year cohort that lives and studies together, almost everyone is connected to almost everyone.
- **Reciprocity measures the data, not friendships.** A LinkedIn connection is always mutual, so each one-sided pair is an artefact: exports downloaded on different days, a name typed differently, or two people with the same name. The original assignment read these pairs as one-way relationships; that was wrong.
- **The small-world test cannot tell.** With density 0.84 and diameter 2, the average path length is fixed by density alone (L = 2 − density), so every degree-preserving random graph has exactly the same L. σ ≈ 1 and ω ≈ 0 say nothing either way. The site and the report explain this rather than claiming a result.
- **Shared names inflate hubs.** Only names link one export to another. If a student lists the same name k times, at least k different people share it, which gives a proven lower bound on merged nodes. Those merges concentrate exactly where a power-law fit looks: at the hubs.

## The website

| Page | What it shows |
| --- | --- |
| Overview | The key numbers and findings, degree CCDFs on log–log axes, and the companies with at least 10 people |
| Explore | The student network as a force-directed graph (d3-force on canvas): coloured by community, sized by PageRank, searchable by ID, with metrics for each student |
| Path finder | Pick two students: the BFS shortest path against an animated random walk, its loop-erased path, and the ratio distribution over all 15,750 pairs |
| Small world | The class compared with 100 degree-preserving random graphs, with σ and ω and why the test is uninformative here |
| Your network | Load your own LinkedIn `Connections.csv`: connections over time, growth rate, top companies and positions. Papa Parse reads it in the browser; nothing is uploaded. A fictional sample file is included. |
| Methods | Cleaning, collisions, every metric, and the limitations |
| About | The original assignment, what v2 adds, and the privacy statement |

| Explore | Path finder, dark mode | 360 px |
| --- | --- | --- |
| ![Explore page with one student selected](docs/screenshots/explore.png) | ![Path finder in dark mode](docs/screenshots/paths-dark.png) | ![Explore on a phone](docs/screenshots/mobile-explore.png) |

## Privacy

The raw exports contain the names and employers of real people who never agreed to be published, so:

- **The raw data never enters the repository.** [`analysis/anonymise.py`](analysis/anonymise.py) reads the exports from their original folder outside the repo (set by `CNG_RAW_DIR` in a gitignored `.env`) and refuses to run on a folder inside it. Students become `S001`–`S126` and everyone else `M00001`…, numbered in the order of a salted HMAC, so the numbering reveals nothing. The salt stays in `.env`.
- **Only anonymised aggregates are published:** the student graph with IDs, and summary statistics. Per-person company data and per-student export sizes are not published. Companies appear only as totals, and only for companies with at least 10 people.
- **A privacy test guards every commit.** [`analysis/privacy_scan.py`](analysis/privacy_scan.py) breaks every tracked file and every file of the built website into runs of 2–5 words and hashes each run with a secret key. It fails if any hash matches a name from the raw data, and also fails on any raw-data file type. The repository holds only the keyed hashes ([`privacy/name_hashes.txt`](privacy/name_hashes.txt)), never the names; CI runs the scan with the key stored as a secret. The scan has already earned its place: it caught a header row (“First Name Last Name”) that the cleaning had counted as a person, and two made-up test names that turned out to belong to real people in the data.
- **The original report is redacted.** [`legacy/v1`](legacy/v1) keeps the original notebooks with their outputs cleared and the local path removed. One chart in the PDF report labelled 15 classmates by name, so the public copy replaces that figure with a placeholder. The rest of the report is unchanged.

## How it is built

**Analysis** ([`analysis/`](analysis)): Python 3.12, NetworkX, pandas, SciPy and `powerlaw`.

- **Cleaning** ([`cng/names.py`](analysis/cng/names.py), [`cng/load.py`](analysis/cng/load.py)):
  - Name normalisation: case, spacing, emoji and symbols, placeholder last names such as “.”, and honorifics.
  - Reads CSV and Excel exports with any preamble, separator or encoding.
  - Removes de-duplicated rows, self-loops and hidden profiles.
  - 111,854 rows → 28,417 unique names (v1 had 27,669 from 120 students; v2 also reads the 6 exports v1 skipped).
- **Metrics** ([`cng/network.py`](analysis/cng/network.py)):
  - Reciprocity, CCDFs, PageRank, betweenness, closeness, clustering, k-core, components, and exact diameter and mean distance for the 28k-node graph.
  - Louvain communities over 20 seeds, and Jaccard overlap.
  - A `powerlaw` fit with a semi-parametric bootstrap goodness-of-fit test and likelihood-ratio comparisons.
- **Small-world test:** 100 degree-preserving random references and 20 lattice references, with bootstrap confidence intervals for σ and ω. The network is so dense that the random references swap edges in the *complement* graph, which preserves the same degrees and mixes about 100× faster than NetworkX's `random_reference`.
- **Random walks** ([`cng/walks.py`](analysis/cng/walks.py)): hand-written BFS, random walk and chronological loop erasure (v1's idea, done properly). The walk is compared with the true shortest path for all 15,750 ordered student pairs.

**Website** ([`web/`](web)): React 19, TypeScript, Vite, Tailwind CSS 4, d3-force and Papa Parse.

- Static and client-only: every route is prerendered to HTML and hydrated after first paint.
- The student graph (120 KB) is fetched only by the pages that draw it.
- Inter and Plus Jakarta Sans; indigo `#4F46E5`, cyan `#06B6D4` and slate; a 12 px radius; light and dark modes.
- Every chart has a table view.

### Tests

| Suite | What it checks |
| --- | --- |
| **pytest** (66 tests, 97% line coverage of `cng/`) | <ul><li>Name normalisation cases.</li><li>CSV/Excel variants.</li><li>BFS against NetworkX on six graph families.</li><li>Random-walk and loop-erasure properties, including a match with v1's pruning.</li><li>Exact full-graph distances against NetworkX.</li><li>Degree preservation of the random references.</li><li>σ > 1.5 on a Watts–Strogatz graph.</li><li>Communities on two cliques.</li><li>Power-law fit recovery.</li><li>The anonymiser end to end on synthetic exports: no name in the output, deterministic IDs.</li><li>The committed hash list contains only hashes.</li></ul> |
| **Vitest + fast-check** (41 tests, 85% statement coverage) | <ul><li>BFS against brute-force distances on random graphs.</li><li>Shortest paths are valid.</li><li>Erased walks are simple paths.</li><li>The CSV parser: preamble, BOM, CRLF, quoted commas, date formats and the sample file.</li><li>The growth summary.</li><li>Every page, search by ID, path finder and uploads.</li></ul> |
| **Playwright** in real Chrome on the production build (28 tests, desktop and 360 px) | <ul><li>Every page with no console errors and no sideways scrolling.</li><li>Search and canvas click on Explore.</li><li>The path finder.</li><li>Analysing the sample and an uploaded file, with no non-GET requests.</li><li>Dark mode persists across reloads.</li><li>Navigation.</li></ul> |
| **Privacy scan** | Every tracked file and the built site, against 27,445 keyed name hashes |

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs:

- Ruff and pytest.
- ESLint, typecheck, Vitest with coverage and the build.
- The privacy scan on the repository and the built site.
- Playwright in Chrome.

**Lighthouse** 12 on the production build:

| Category | Mobile | Desktop |
| --- | --- | --- |
| Performance | 99 on every page (one run of Explore scored 90 while the machine was busy) | 100 |
| Accessibility, Best Practices, SEO | 100 on every page | 100 |

Cumulative layout shift is 0 on every page.

## Run it locally

```bash
# Website (uses the committed, anonymised results)
cd web
npm ci
npm run dev          # http://localhost:5173
npm test             # Vitest
npm run build        # typecheck, build and prerender
npm run preview      # http://localhost:4181
npm run test:e2e     # Playwright against the preview (needs Chrome)

# Analysis tests
cd analysis
python -m venv .venv && .venv/Scripts/activate   # or source .venv/bin/activate
pip install -r requirements-dev.txt
ruff check . && pytest
```

Re-running the analysis needs the raw exports, which are private. Copy [`.env.example`](.env.example) to `.env` and fill in `CNG_SALT`, `CNG_SCAN_KEY` and `CNG_RAW_DIR`. Then run `python anonymise.py && python analyse.py` (about 15 minutes, mostly the power-law bootstrap and the reference graphs), and `python privacy_scan.py --dist ../web/dist` before committing.

## Deploying

A static Vite site on Vercel:

- Root directory: `web`.
- Headers and SPA rewrites are in [`web/vercel.json`](web/vercel.json).
- The site needs no environment variables. The only secret is `CNG_SCAN_KEY`, a GitHub Actions secret used by the privacy scan.

## Team & Credits

- **Arjun Kadam:** a solo project. Arjun did the original assignment for *Mathematical Foundations and Computing* (second semester, B.Tech CS, Sitare University), including the cleaning and analysis notebooks and the report in [`legacy/v1`](legacy/v1), and he built this version 2.
- **Classmates:** contributed their LinkedIn connection exports. They are not named here, by design.
- **Open-source tools:** NetworkX, pandas, SciPy, [`powerlaw`](https://github.com/jeffalstott/powerlaw), React, d3-force and Papa Parse.

## License

[MIT](LICENSE) © 2026 Arjun Kadam
