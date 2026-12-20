import type { ReactNode } from 'react';
import { num, pct, pValue } from '../components/charts';
import { PageHeader } from '../components/ui';
import { results } from '../lib/results';
import { useTitle } from '../lib/useTitle';

const { quality: q, collisions: c, reciprocity: r, reciprocity_without_colliding_names: r2, overview: o, degrees, communities: cm, overlap: ov, structure: st } = results;
const pl = degrees.power_law;

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="card" aria-labelledby={id}>
      <h2 id={id} className="text-lg font-bold tracking-tight">
        {title}
      </h2>
      <div className="mt-2 space-y-2 text-sm leading-relaxed">{children}</div>
    </section>
  );
}

function Rows({ rows }: { rows: [string, number | string][] }) {
  return (
    <table className="data-table">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <th scope="row" className="font-normal">
              {k}
            </th>
            <td className="num text-right font-semibold">{typeof v === 'number' ? num(v) : v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Methods() {
  useTitle('Methods & limitations');
  return (
    <>
      <PageHeader title="Methods & limitations" description="How the raw exports became a network, what each number means, and what this data cannot tell you." />
      <div className="grid max-w-4xl gap-4">
        <Section id="data" title="The data">
          <p>
            Each of {o.students} students downloaded their LinkedIn connections (first name, last name, company) and submitted the file through a form. Together the files have {num(q.rows)} rows. Only names link one file to another: there are no profile URLs or IDs, so “the
            same person” means “the same cleaned name”.
          </p>
          <p>
            v1 used {o.v1.students} students, {num(o.v1.rows)} rows and {num(o.v1.unique_names)} unique names. v2 also reads the {o.students - o.v1.students} exports v1 skipped (Excel files and a student whose name another student shares).
          </p>
        </Section>

        <Section id="cleaning" title="Cleaning names">
          <p>
            Names are case-folded and have spacing, emoji and symbols removed. Placeholder last names such as “.” or “-” are dropped, and so are honorifics like “Dr” when a name remains. Hidden profiles (“LinkedIn Member”) are left out. A student’s own name in their list
            (a self-loop) is removed, and a person listed twice in one export counts once.
          </p>
          <Rows
            rows={[
              ['Rows in all exports', q.rows],
              ['Rows changed by normalisation', q.rows_changed_by_normalisation],
              ['Rows containing emoji or symbols', q.rows_with_symbols],
              ['Rows with no usable name (hidden or empty)', q.rows_unusable],
              ['Duplicate rows within one export', q.duplicate_rows_within_export],
              ['Self-loops removed', q.self_loops],
              ['Rows naming a student ambiguously', q.rows_ambiguous_student_name],
              ['Unique names before cleaning', q.naive_unique_names],
              ['Unique names after cleaning', q.normalised_unique_names],
            ]}
          />
        </Section>

        <Section id="collisions" title="Name collisions: one node, several people">
          <p>
            Two different people with the same common first and last name become one node. That merged node looks like a hub: it collects the connections of everyone with that name. The size of the problem can be bounded but not measured exactly.
          </p>
          <p>
            <strong>A proven lower bound.</strong> If one student lists the same name k times, at least k different people have it (one person cannot be your connection twice). By that test, {num(c.proven_nodes)} nodes ({pct(c.proven_share)} of the{' '}
            {num(c.other_nodes)} non-students) merge two or more people, hiding at least {num(c.hidden_people_lower_bound)} extra people. Those nodes carry {pct(c.edges_on_proven_share)} of all connections.
          </p>
          <p>
            <strong>A weaker signal.</strong> {num(c.multi_company_nodes)} nodes ({pct(c.multi_company_share)}) appear with two or more different companies. Some are one person who changed jobs between exports, some are two people.
          </p>
          <p>
            <strong>Hubs are hit hardest.</strong> Among the 100 most-listed people, {pct(c.hubs['100'].proven, 0)} are proven merges and {pct(c.hubs['100'].multi_company, 0)} appear with several companies; among the top 1,000, {pct(c.hubs['1000'].proven, 0)} and{' '}
            {pct(c.hubs['1000'].multi_company, 0)}. So the head of the degree distribution, the part a power-law fit cares about most, is the least trustworthy part.
          </p>
          <p>
            Within the class, {c.students_with_colliding_name} students have a name that someone else also has (as proven above), touching {num(c.student_edges_to_colliding_names)} links between students.
          </p>
        </Section>

        <Section id="reciprocity" title="Reciprocity, and why it is only measurable between students">
          <p>
            Reciprocity asks: when A lists B, does B list A? It needs both lists, and we have lists only for the {o.students} students. For the other {num(o.other_people)} people we see only who lists them, never whom they list, so the question cannot be asked.
          </p>
          <p>
            Between students, {pct(r.reciprocity)} of linked pairs are mutual ({num(r.mutual_pairs)} mutual, {num(r.one_sided_pairs)} one-sided). Leaving out students whose name collides gives {pct(r2.reciprocity)}. Because a LinkedIn connection is always mutual, the
            one-sided pairs measure the data, not the friendships: exports downloaded weeks apart, a name typed differently in two places, or a link to a different person with the same name.
          </p>
        </Section>

        <Section id="metrics" title="Metrics">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Two graphs.</strong> The student graph is directed (A → B when A lists B) and, for path and clustering metrics, undirected (linked if either lists the other). The full graph adds everyone the students list: {num(o.people)} nodes, {num(o.full_edges)} edges.
            </li>
            <li>
              <strong>Degree distribution.</strong> Fitted with the <code>powerlaw</code> package (discrete, x<sub>min</sub> chosen by KS distance): α = {pl.alpha.toFixed(2)}, x<sub>min</sub> = {pl.xmin}. A semi-parametric bootstrap ({pl.bootstraps} samples) gives
              goodness-of-fit p {pl.gof_p < 1 / pl.bootstraps ? `< ${1 / pl.bootstraps}` : `= ${pl.gof_p.toFixed(2)}`}, so the power law is rejected. Likelihood ratios: lognormal R = {pl.vs.lognormal.R.toFixed(1)} (p {pValue(pl.vs.lognormal.p).startsWith('<') ? '' : '= '}{pValue(pl.vs.lognormal.p)}), truncated power law R = {pl.vs.truncated_power_law.R.toFixed(1)}, exponential R ={' '}
              {pl.vs.exponential.R.toFixed(1)} (negative favours the alternative).
            </li>
            <li>
              <strong>Centrality.</strong> PageRank (on the directed graph), betweenness and closeness (undirected). With diameter {st.diameter}, betweenness is tiny for everyone: median {st.betweenness.median.toExponential(1)}.
            </li>
            <li>
              <strong>k-core.</strong> The innermost core has {st.max_core_size} students, each linked to at least {st.max_core} others in it.
            </li>
            <li>
              <strong>Communities.</strong> Louvain, best of {cm.seeds} seeds: {cm.count} communities, modularity {cm.modularity.toFixed(3)} (runs ranged {cm.modularity_runs.min.toFixed(3)}–{cm.modularity_runs.max.toFixed(3)}). Values near 0 mean the split is barely better than chance; the
              partitions also disagree between seeds (median Rand index {cm.rand_index_vs_best.median.toFixed(2)} against the best).
            </li>
            <li>
              <strong>Overlap.</strong> Jaccard similarity of two students’ connection lists: median {ov.linked.median.toFixed(3)} for linked pairs and {ov.unlinked.median.toFixed(3)} for unlinked
              {ov.mann_whitney_p !== null && ` (Mann–Whitney p = ${pValue(ov.mann_whitney_p)})`}. Linked students do not share more of their wider network than unlinked ones; in a class this dense, everyone draws on the same pool.
            </li>
            <li>
              <strong>Paths.</strong> Exact: BFS from every student for the full graph, which is enough because non-students are only reached through students. Random walks and BFS are implemented by hand and checked against NetworkX in the tests.
            </li>
          </ul>
        </Section>

        <Section id="limits" title="Limitations">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>A partial, star-shaped view.</strong> We see each student’s connections, but not the connections among the people they list. The full graph is {o.students} stars glued together where they share people, so its clustering, communities and paths describe the
              sample, not LinkedIn.
            </li>
            <li>
              <strong>Self-reported exports.</strong> Files were downloaded on different days and some were edited before submission. Missing or extra rows cannot be detected.
            </li>
            <li>
              <strong>Names as identity.</strong> See name collisions above. The reverse also happens: one person written two ways (an initial in one export, the full surname in another) becomes two nodes.
            </li>
            <li>
              <strong>A single class.</strong> {o.students} students from one cohort is a small, unusual sample; nothing here generalises to LinkedIn or to other universities.
            </li>
          </ul>
        </Section>

        <Section id="privacy" title="Privacy">
          <p>
            The raw exports never leave my laptop. A local script replaces students with IDs S001–S{o.students} and everyone else with M-numbers, ordered by a salted hash so the order reveals nothing. Only aggregates and the anonymised student graph are published, and per-person
            company data is not. Companies appear only as totals for those with at least {results.companies.min_people} people.
          </p>
          <p>
            A test hashes every two-to-five-word phrase in every file in the repository and in the built website, and fails if any matches a name from the raw data. The repository holds only those keyed hashes, never the names.
          </p>
        </Section>
      </div>
    </>
  );
}
