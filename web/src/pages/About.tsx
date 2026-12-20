import { Link } from 'react-router';
import { num } from '../components/charts';
import { PageHeader } from '../components/ui';
import { results } from '../lib/results';
import { useTitle } from '../lib/useTitle';

const { overview: o } = results;
const REPO = 'https://github.com/arjunkadampatil/campus-network-graph';

export default function About() {
  useTitle('About');
  return (
    <>
      <PageHeader title="About this project" />
      <div className="grid max-w-3xl gap-4 text-sm leading-relaxed">
        <section className="card" aria-labelledby="origin">
          <h2 id="origin" className="text-lg font-bold tracking-tight">
            Where it started
          </h2>
          <p className="mt-2">
            This began as my assignment for <em>Mathematical Foundations and Computing</em> in the second semester of my B.Tech in Computer Science at Sitare University. Classmates shared their LinkedIn connection exports; I cleaned them in a Jupyter notebook, built the
            network with NetworkX, measured degrees and centrality, and searched for paths with a random walk that pruned its own loops. The original notebooks and report are in the repository under{' '}
            <a className="link" href={`${REPO}/tree/main/legacy/v1`}>
              legacy/v1
            </a>
            , with outputs cleared and one chart that showed classmates’ names redacted.
          </p>
        </section>

        <section className="card" aria-labelledby="v2">
          <h2 id="v2" className="text-lg font-bold tracking-tight">
            What v2 adds
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>All {o.students} exports, including the Excel files v1 skipped ({o.v1.students} → {o.students} students).</li>
            <li>Tested name cleaning, and a measured estimate of how often two people share a name and merge into one node.</li>
            <li>Reciprocity reinterpreted: LinkedIn links are mutual, so one-sided pairs measure data quality.</li>
            <li>A proper power-law fit and test instead of reading a straight line off a log–log plot.</li>
            <li>A small-world test against {results.small_world.references} degree-preserving random graphs, with confidence intervals, and an honest note on why it is uninformative here.</li>
            <li>Hand-written BFS and random walk, checked against NetworkX, run on all {num(results.walks.pairs)} student pairs.</li>
            <li>Anonymisation, a privacy test over the repository and the website, and this static site.</li>
            <li>An analyser for your own LinkedIn export that runs entirely in your browser.</li>
          </ul>
        </section>

        <section className="card" aria-labelledby="privacy-statement">
          <h2 id="privacy-statement" className="text-lg font-bold tracking-tight">
            Privacy statement
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>No real person’s name appears on this site or in its repository. Students are S001–S{o.students}; everyone else is reduced to counts.</li>
            <li>The raw exports stay on my laptop and are not in the repository or its history.</li>
            <li>No per-person company data is published; companies appear only as totals for those with at least {results.companies.min_people} people.</li>
            <li>The site has no server, no analytics and no cookies. A theme preference is kept in your browser’s local storage.</li>
            <li>
              A file you load on <Link className="link" to="/your-network">Your network</Link> is parsed in your browser and never uploaded.
            </li>
          </ul>
        </section>

        <section className="card" aria-labelledby="credits">
          <h2 id="credits" className="text-lg font-bold tracking-tight">
            Credits
          </h2>
          <p className="mt-2">
            A solo project by Arjun Kadam, both the original assignment and this version. My classmates contributed their connection exports, and the project would not exist without them. Built with NetworkX, pandas, powerlaw, React, d3-force and Papa Parse. Source code under the MIT licence on{' '}
            <a className="link" href={REPO}>
              GitHub
            </a>
            .
          </p>
        </section>
      </div>
    </>
  );
}
