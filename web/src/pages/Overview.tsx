import { Link } from 'react-router';
import { ChartCard, num, pct, pValue, RankBars, Stat, XYChart } from '../components/charts';
import { PageHeader } from '../components/ui';
import { results } from '../lib/results';
import { useTitle } from '../lib/useTitle';

const { overview: o, reciprocity: r, structure: st, communities: cm, collisions: col, degrees: dg, companies } = results;
const pl = dg.power_law;

const ccdfTable = (rows: [number, number][], xName: string) => (
  <table className="data-table">
    <thead>
      <tr>
        <th scope="col">{xName}</th>
        <th scope="col" className="text-right">Share with at least this many</th>
      </tr>
    </thead>
    <tbody>
      {rows.map(([x, y]) => (
        <tr key={x}>
          <td className="num">{x}</td>
          <td className="num text-right">{y.toPrecision(3)}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

export default function Overview() {
  useTitle('How a class of 126 students is connected on LinkedIn');
  return (
    <>
      <PageHeader
        title={`How a class of ${o.students} students is connected on LinkedIn`}
        description={`In my second semester, ${o.students} classmates shared their LinkedIn connection lists for a Mathematical Foundations and Computing assignment. This is the network analysis redone properly: cleaner data, honest statistics, and every person replaced by an anonymous ID.`}
        actions={
          <>
            <Link className="btn btn-primary" to="/explore">
              Explore the network
            </Link>
            <Link className="btn btn-ghost" to="/your-network">
              Analyse your own
            </Link>
          </>
        }
      />

      <h2 className="sr-only">Key numbers</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Students" value={num(o.students)} note={`${o.students_found_as_connections} also appear in someone else’s list`} />
        <Stat label="People in the network" value={num(o.people)} note={`${num(o.other_people)} besides the students`} />
        <Stat label="Connections" value={num(o.full_edges)} note="unique links in the whole network" />
        <Stat label="Student pairs linked" value={pct(o.student_density)} note={`${num(o.student_pairs_linked)} of ${num((o.students * (o.students - 1)) / 2)} possible pairs`} />
        <Stat label="Reciprocity" value={pct(r.reciprocity)} note={`${num(r.mutual_pairs)} mutual pairs, ${num(r.one_sided_pairs)} one-sided`} />
        <Stat label="Clustering" value={st.clustering_avg.toFixed(3)} note="average over students" />
        <Stat label="Average path" value={`${st.mean_distance.toFixed(3)} links`} note={`between students; diameter ${st.diameter}. Whole network: ${st.full_distances.mean_distance.toFixed(2)}, diameter ${st.full_distances.diameter}`} />
        <Stat label="Communities" value={`${cm.count}`} note={`modularity ${cm.modularity.toFixed(3)}: almost no community structure`} />
      </div>

      <section className="card mt-4" aria-labelledby="findings">
        <h2 id="findings" className="text-base font-bold tracking-tight">
          What the analysis found
        </h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
          <li>
            <strong>The class is nearly a complete graph.</strong> {pct(o.student_density)} of all student pairs are linked, any two students are at most {st.diameter} links apart, and Louvain finds only {cm.count} weak communities (modularity {cm.modularity.toFixed(3)}). In a first-year cohort that lives and studies together, almost everyone connects with almost everyone.
          </li>
          <li>
            <strong>Reciprocity is a data-quality check, not a social finding.</strong> A LinkedIn connection is mutual by design, so every one-sided link ({pct(1 - r.reciprocity)} of linked pairs) comes from the data: exports taken on different days, names typed differently, or two people sharing a name. v1 read them as one-way friendships; that was wrong. <Link className="link" to="/methods">Why</Link>
          </li>
          <li>
            <strong>Shared names inflate the hubs.</strong> At least {num(col.proven_nodes)} nodes ({pct(col.proven_share)}) provably merge two or more people with the same name, and they carry {pct(col.edges_on_proven_share)} of all connections. Among the 100 most-listed people, {pct(col.hubs['100'].proven, 0)} are such merged names.
          </li>
          <li>
            <strong>No power law.</strong> The degree distribution is heavy-tailed, but a fitted power law (α = {pl.alpha.toFixed(2)}) fails the goodness-of-fit test (p {pl.gof_p < 1 / pl.bootstraps ? `< ${1 / pl.bootstraps}` : `= ${pl.gof_p.toFixed(2)}`}), and a lognormal fits better (R = {pl.vs.lognormal.R.toFixed(1)}, p {pValue(pl.vs.lognormal.p).startsWith('<') ? '' : '= '}{pValue(pl.vs.lognormal.p)}).
          </li>
          <li>
            <strong>The small-world test is uninformative here.</strong> The network is too dense for it: σ = {results.small_world.sigma.toFixed(4)}. <Link className="link" to="/small-world">See why</Link>
          </li>
        </ul>
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="How many students list each person"
          description={`Complementary CDF on log–log axes for the ${num(o.other_people)} people who are not in the class. ${pct(dg.other_people.listed_by_one, 0)} are listed by only one student.`}
          table={ccdfTable(dg.other_people.ccdf, 'Listed by students')}
        >
          <XYChart
            logX
            logY
            series={[{ name: 'People', color: 'var(--series-1)', points: dg.other_people.ccdf }]}
            xLabel="Listed by this many students (k)"
            yLabel="Share listed by ≥ k"
            label="Complementary CDF of how many students list each person, log–log axes. It falls steeply, with a long tail."
          />
        </ChartCard>
        <ChartCard
          title="Links within the class"
          description="Complementary CDF of how many classmates each student lists (out) and is listed by (in)."
          table={ccdfTable(dg.student_in.ccdf, 'Listed by classmates')}
        >
          <XYChart
            series={[
              { name: 'Listed by (in)', color: 'var(--series-1)', points: dg.student_in.ccdf },
              { name: 'Lists (out)', color: 'var(--series-2)', points: dg.student_out.ccdf, dashed: true },
            ]}
            xLabel="Classmates (k)"
            yLabel="Share of students with ≥ k"
            label={`How many classmates each student is linked to. The median student lists ${dg.student_out.summary.median} and is listed by ${dg.student_in.summary.median}.`}
          />
        </ChartCard>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ChartCard
          title="Where the network works"
          description={`Companies with at least ${companies.min_people} people in the network (${companies.count_with_min_people} of ${num(companies.companies_total)} companies). Counts are people, not connections. Names are cut at the first comma, so an institution’s campuses count together. Only these totals are published.`}
        >
          <RankBars label="Companies by number of people in the network" items={companies.top.slice(0, 15).map(([name, value]) => ({ name, value }))} />
        </ChartCard>
        <section className="card" aria-labelledby="next">
          <h2 id="next" className="text-base font-bold tracking-tight">
            Go further
          </h2>
          <ul className="mt-2 space-y-2 text-sm">
            <li>
              <Link className="link font-semibold" to="/explore">Explore</Link>: the student network as a force-directed graph, sized by PageRank.
            </li>
            <li>
              <Link className="link font-semibold" to="/paths">Path finder</Link>: BFS against a random walk between any two students.
            </li>
            <li>
              <Link className="link font-semibold" to="/small-world">Small world</Link>: the rewiring test and why it says nothing here.
            </li>
            <li>
              <Link className="link font-semibold" to="/your-network">Your network</Link>: load your own export, parsed only in your browser.
            </li>
            <li>
              <Link className="link font-semibold" to="/methods">Methods &amp; limitations</Link>: cleaning, name collisions and what the data cannot show.
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}
