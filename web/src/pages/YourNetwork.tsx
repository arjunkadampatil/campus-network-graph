import { useId, useState } from 'react';
import { Bars, ChartCard, num, pct, RankBars, Stat } from '../components/charts';
import { PageHeader } from '../components/ui';
import { parseConnections, summarise, type ParseResult, type Summary } from '../lib/connections';
import { useTitle } from '../lib/useTitle';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (key: string) => `${MONTH_NAMES[+key.slice(5) - 1]} ${key.slice(0, 4)}`;
const dateLabel = (d: Date | null) => (d ? `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}` : '–');

interface Loaded {
  name: string;
  parsed: ParseResult;
  summary: Summary;
}

export default function YourNetwork() {
  useTitle('Analyse your own network');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputId = useId();

  function load(name: string, text: string) {
    try {
      const parsed = parseConnections(text);
      if (!parsed.connections.length) throw new Error('The file has a header but no connections.');
      setLoaded({ name, parsed, summary: summarise(parsed.connections) });
      setError(null);
    } catch (e) {
      setLoaded(null);
      setError((e as Error).message);
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 20_000_000) {
      setError('That file is over 20 MB, which is far larger than a LinkedIn connections export.');
      return;
    }
    setBusy(true);
    load(file.name, await file.text());
    setBusy(false);
  }

  async function sample() {
    setBusy(true);
    try {
      const res = await fetch('/sample/Connections-sample.csv');
      if (!res.ok) throw new Error(`Could not load the sample (HTTP ${res.status}).`);
      load('Connections-sample.csv (fictional)', await res.text());
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      <PageHeader
        title="Analyse your own network"
        description="Load the Connections.csv file from your LinkedIn data export to see how your network grew and where your connections work."
      />
      <section className="card mb-4" aria-labelledby="privacy-note">
        <h2 id="privacy-note" className="text-base font-bold tracking-tight">
          Your file stays on your device
        </h2>
        <p className="mt-1 text-sm">
          The file is read and parsed by JavaScript in this browser tab (with Papa Parse). Nothing is uploaded, stored or sent anywhere: the site has no server, and its security policy only lets the page talk to its own static files. Close the tab and it is gone.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label htmlFor={inputId} className="btn btn-primary cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary">
            Choose Connections.csv
            <input id={inputId} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <button type="button" className="btn btn-ghost" onClick={sample} disabled={busy}>
            Try a fictional sample
          </button>
          <a className="link text-sm" href="/sample/Connections-sample.csv" download>
            Download the sample
          </a>
        </div>
        <details className="mt-3 text-sm">
          <summary className="link cursor-pointer">Where do I get this file?</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>On LinkedIn, open Settings &amp; Privacy → Data privacy → Get a copy of your data.</li>
            <li>Choose “Connections” (or the full archive) and request the archive.</li>
            <li>LinkedIn emails a link, usually within minutes. The zip contains Connections.csv.</li>
          </ol>
          <p className="muted mt-2">Only the Company, Position and Connected On columns are used. Names, URLs and email addresses in the file are read past and never shown.</p>
        </details>
      </section>

      {error && (
        <p role="alert" className="card mb-4 border-red-300 text-sm text-red-800 dark:border-red-800 dark:text-red-200">
          {error}
        </p>
      )}
      {busy && <p className="muted text-sm">Reading…</p>}
      {loaded && <Report loaded={loaded} />}
    </>
  );
}

function Report({ loaded }: { loaded: Loaded }) {
  const { summary: s, parsed } = loaded;
  const labels = s.months.map((m) => monthLabel(m.month));
  return (
    <div aria-live="polite">
      <h2 className="mb-3 text-lg font-bold tracking-tight">
        {loaded.name}: {num(s.total)} connections
      </h2>
      {(parsed.skipped > 0 || parsed.undated > 0) && (
        <p className="muted mb-3 text-sm">
          {parsed.skipped > 0 && `${parsed.skipped} empty rows skipped. `}
          {parsed.undated > 0 && `${parsed.undated} connections have no readable date and are left out of the timeline.`}
        </p>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="First connection" value={dateLabel(s.first)} note={`latest ${dateLabel(s.last)}`} />
        <Stat label="Last 12 months" value={num(s.last12)} note={s.growth === null ? 'no earlier year to compare' : `${s.growth >= 0 ? '+' : ''}${pct(s.growth, 0)} on the 12 months before (${num(s.previous12)})`} />
        <Stat label="Per month" value={num(s.perMonth)} note="average since the first connection" />
        <Stat label="Busiest month" value={s.busiest ? monthLabel(s.busiest.month) : '–'} note={s.busiest ? `${s.busiest.added} new connections` : undefined} />
      </div>
      {s.months.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard
            title="New connections per month"
            description="Counted from the Connected On column."
            table={<MonthTable s={s} />}
          >
            <Bars labels={labels} series={[{ name: 'New connections', color: 'var(--series-1)', values: s.months.map((m) => m.added) }]} xLabel="Month" yLabel="New connections" label={`New connections per month, ${labels[0]} to ${labels[labels.length - 1]}.`} />
          </ChartCard>
          <ChartCard title="Total connections over time" description="Running total at the end of each month." table={<MonthTable s={s} />}>
            <Bars labels={labels} series={[{ name: 'Total', color: 'var(--series-3)', values: s.months.map((m) => m.total) }]} xLabel="Month" yLabel="Connections" label={`Running total of connections, reaching ${num(s.total)}.`} />
          </ChartCard>
        </div>
      )}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Top companies" description={`${pct(s.withCompany / Math.max(s.total, 1), 0)} of connections list a company.`}>
          {s.companies.length ? <RankBars label="Top companies by number of connections" items={s.companies.map((c) => ({ name: c.name, value: c.count }))} /> : <p className="muted text-sm">No companies in this file.</p>}
        </ChartCard>
        <ChartCard title="Top positions" description="Job titles exactly as written, ignoring case.">
          {s.positions.length ? <RankBars label="Top positions by number of connections" color="var(--series-2)" items={s.positions.map((c) => ({ name: c.name, value: c.count }))} /> : <p className="muted text-sm">No positions in this file.</p>}
        </ChartCard>
      </div>
    </div>
  );
}

function MonthTable({ s }: { s: Summary }) {
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th scope="col">Month</th>
          <th scope="col" className="text-right">New</th>
          <th scope="col" className="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        {s.months.map((m) => (
          <tr key={m.month}>
            <td>{monthLabel(m.month)}</td>
            <td className="num text-right">{m.added}</td>
            <td className="num text-right">{m.total}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
