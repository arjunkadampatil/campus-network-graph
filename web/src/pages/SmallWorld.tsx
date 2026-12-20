import { Link } from 'react-router';
import { Bars, ChartCard, num, Stat } from '../components/charts';
import { PageHeader } from '../components/ui';
import { results, type RefStats } from '../lib/results';
import { useTitle } from '../lib/useTitle';

const sw = results.small_world;
const f4 = (v: number) => v.toFixed(4);

/** Bins the reference values, widened so the observed value falls inside a bin. */
function binValues(values: number[], observed: number, bins = 12) {
  const lo = Math.min(...values, observed);
  const hi = Math.max(...values, observed);
  if (hi - lo < 1e-9) return null;
  const width = (hi - lo) / bins;
  const counts = new Array<number>(bins).fill(0);
  const at = (v: number) => Math.min(bins - 1, Math.floor((v - lo) / width));
  for (const v of values) counts[at(v)]++;
  const labels = counts.map((_, i) => f4(lo + width * (i + 0.5)));
  return { labels, counts, marker: at(observed) };
}

function RefChart({ title, description, stats, observed, symbol }: { title: string; description: string; stats: RefStats; observed: number; symbol: string }) {
  const bins = binValues(stats.values, observed);
  return (
    <ChartCard
      title={title}
      description={description}
      table={
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Reference graph</th>
              <th scope="col" className="text-right">{symbol}</th>
            </tr>
          </thead>
          <tbody>
            {stats.values.map((v, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td className="num text-right">{f4(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {bins ? (
        <Bars
          labels={bins.labels}
          series={[{ name: 'Random graphs', color: 'var(--series-other)', values: bins.counts }]}
          marker={{ index: bins.marker, label: `class: ${f4(observed)}` }}
          xLabel={`${symbol} (bin centre)`}
          yLabel="Random graphs"
          label={`${title}. The class network's value, ${f4(observed)}, is marked against ${stats.values.length} random graphs.`}
        />
      ) : (
        <p className="rounded-card bg-slate-50 p-6 text-center text-sm dark:bg-slate-950">
          All {stats.values.length} random graphs have {symbol} = <span className="num font-semibold">{f4(stats.mean)}</span>, exactly the class network’s value. There is nothing to plot.
        </p>
      )}
    </ChartCard>
  );
}

export default function SmallWorld() {
  useTitle('Is it a small world?');
  return (
    <>
      <PageHeader
        title="Is it a small world?"
        description={`A small-world network has short paths, like a random graph, and much more clustering than a random graph with the same degrees. To test that, the analysis compared the student network with ${sw.references} random graphs that keep every student’s number of links but shuffle who they link to.`}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Clustering C" value={f4(sw.C)} note={`random graphs: ${f4(sw.C_rand.mean)} ± ${f4(sw.C_rand.sd)}`} />
        <Stat label="Average path L" value={f4(sw.L)} note={`random graphs: ${f4(sw.L_rand.mean)} ± ${f4(sw.L_rand.sd)}`} />
        <Stat label="Sigma" value={`σ = ${f4(sw.sigma)}`} note={`95% CI ${f4(sw.sigma_ci[0])} to ${f4(sw.sigma_ci[1])}; a small world has σ well above 1`} />
        <Stat label="Omega" value={`ω = ${f4(sw.omega)}`} note={`95% CI ${f4(sw.omega_ci[0])} to ${f4(sw.omega_ci[1])}; a small world has ω near 0`} />
      </div>

      <section className="card mb-4 max-w-none" aria-labelledby="verdict">
        <h2 id="verdict" className="text-base font-bold tracking-tight">
          The verdict: the test cannot tell
        </h2>
        <div className="mt-2 space-y-2 text-sm leading-relaxed">
          <p>
            The class is <strong>{(sw.density * 100).toFixed(1)}%</strong> of the way to a complete graph: of all possible pairs of students, that share are linked. In a network that dense every student is at most two links from every other, so the average
            path is fixed by the density alone (L = 2 − density = {f4(2 - sw.density)}). Any graph with the same number of links has the same L. The same density also forces clustering up: two random neighbours of a student are linked {(sw.density * 100).toFixed(0)}% of the time
            even with no structure at all.
          </p>
          <p>
            So σ = (C / C<sub>rand</sub>) ÷ (L / L<sub>rand</sub>) comes out near 1 and ω = L<sub>rand</sub>/L − C/C<sub>latt</sub> near 0. Neither number says the class is or is not a small world. The small-world idea is about sparse networks, where most people
            know only a few others; a class where everyone knows almost everyone is past that point. The clustering is {sw.C_z !== null && sw.C_z > 2 ? 'measurably' : 'not measurably'} above the random graphs{sw.C_z !== null && ` (z = ${num(sw.C_z)})`}, but the gap is {f4(sw.C - sw.C_rand.mean)} on a scale where both values
            are near 0.9.
          </p>
          <p>
            The larger network, students plus everyone they listed, is sparse and does have short paths (mean {num(results.structure.full_distances.mean_distance)} links, at most {results.structure.full_distances.diameter}). It is also a star-shaped sample: only students’ links are
            known, so a fair small-world test of it is not possible either. See <Link className="link" to="/methods">Methods</Link>.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <RefChart title="Clustering: class vs random graphs" description={`Average clustering coefficient of each of the ${sw.references} degree-preserving random graphs; the dashed line is the class network.`} stats={sw.C_rand} observed={sw.C} symbol="C" />
        <RefChart title="Average path length: class vs random graphs" description="Mean shortest-path length of each random graph; the dashed line is the class network." stats={sw.L_rand} observed={sw.L} symbol="L" />
      </div>

      <section className="card mt-4" aria-labelledby="how">
        <h2 id="how" className="text-base font-bold tracking-tight">
          How the reference graphs were made
        </h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>
            <strong>{sw.references} random graphs</strong>: double-edge swaps that keep every student’s degree ({sw.niter} swaps per edge). Because the network is so dense, swaps were done on its complement (the missing links), which preserves the same degrees and mixes
            much faster. Disconnected results were redrawn.
          </li>
          <li>
            <strong>{sw.lattice_references} lattice graphs</strong> for ω: swaps that keep degrees and move links towards a ring, as in NetworkX’s <code>lattice_reference</code> ({sw.lattice_niter} rounds). Lattice clustering: {f4(sw.C_latt.mean)} ± {f4(sw.C_latt.sd)}.
          </li>
          <li>Confidence intervals: 5,000 bootstrap resamples of the reference graphs (percentile method).</li>
        </ul>
      </section>
    </>
  );
}
