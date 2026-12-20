/** Reads a LinkedIn "Connections.csv" export in the browser and summarises it. Nothing is uploaded. */
import Papa from 'papaparse';

export interface Connection {
  company: string;
  position: string;
  connectedOn: Date | null;
}

export interface ParseResult {
  connections: Connection[];
  skipped: number;
  undated: number;
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };

/** "15 Mar 2024" (LinkedIn's format), also "2024-03-15" and "15/03/2024". Dates are UTC midnight. */
export function parseDate(text: string): Date | null {
  const s = text.trim();
  let m = /^(\d{1,2})[\s-]([A-Za-z]{3,4})[a-z]*[\s-](\d{4})$/.exec(s);
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) return valid(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return valid(+m[1], +m[2] - 1, +m[3]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return valid(+m[3], +m[2] - 1, +m[1]);
  return null;
}

function valid(y: number, mo: number, d: number): Date | null {
  const date = new Date(Date.UTC(y, mo, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo && date.getUTCDate() === d ? date : null;
}

/** LinkedIn puts a few "Notes:" lines before the header; find the header and parse from there. */
export function parseConnections(text: string): ParseResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const start = lines.findIndex((l) => /first name/i.test(l) && /(company|connected on)/i.test(l));
  if (start === -1) throw new Error('This does not look like a LinkedIn Connections.csv export: no "First Name … Connected On" header was found.');
  const parsed = Papa.parse<Record<string, string>>(lines.slice(start).join('\n'), { header: true, skipEmptyLines: 'greedy', transformHeader: (h) => h.trim().toLowerCase() });
  const connections: Connection[] = [];
  let skipped = 0;
  let undated = 0;
  for (const row of parsed.data) {
    const first = (row['first name'] ?? '').trim();
    const last = (row['last name'] ?? '').trim();
    if (!first && !last) {
      skipped++;
      continue;
    }
    const connectedOn = parseDate(row['connected on'] ?? '');
    if (!connectedOn) undated++;
    connections.push({ company: (row['company'] ?? '').trim(), position: (row['position'] ?? '').trim(), connectedOn });
  }
  return { connections, skipped, undated };
}

export interface Summary {
  total: number;
  first: Date | null;
  last: Date | null;
  months: { month: string; added: number; total: number }[];
  last12: number;
  previous12: number;
  growth: number | null; // last 12 months against the 12 before, as a fraction
  perMonth: number; // mean additions per month since the first connection
  busiest: { month: string; added: number } | null;
  companies: { name: string; count: number }[];
  positions: { name: string; count: number }[];
  withCompany: number;
}

const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

function top(values: string[], n: number) {
  const display = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const v of values) {
    const key = v.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!key) continue;
    if (!display.has(key)) display.set(key, v.replace(/\s+/g, ' ').trim());
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([k, count]) => ({ name: display.get(k)!, count }));
}

/** `today` is the end of the timeline and of the 12-month windows (defaults to the latest connection). */
export function summarise(connections: Connection[], today?: Date): Summary {
  const dated = connections.filter((c) => c.connectedOn).map((c) => c.connectedOn!) .sort((a, b) => a.getTime() - b.getTime());
  const first = dated[0] ?? null;
  const last = dated[dated.length - 1] ?? null;
  const end = today ?? last;
  const months: Summary['months'] = [];
  if (first && end) {
    const counts = new Map<string, number>();
    for (const d of dated) counts.set(monthKey(d), (counts.get(monthKey(d)) ?? 0) + 1);
    let total = 0;
    for (let y = first.getUTCFullYear(), m = first.getUTCMonth(); y < end.getUTCFullYear() || (y === end.getUTCFullYear() && m <= end.getUTCMonth()); m === 11 ? (y++, (m = 0)) : m++) {
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const added = counts.get(key) ?? 0;
      total += added;
      months.push({ month: key, added, total });
    }
  }
  const year = 365.25 * 24 * 3600 * 1000;
  const t = end?.getTime() ?? 0;
  const last12 = dated.filter((d) => d.getTime() > t - year).length;
  const previous12 = dated.filter((d) => d.getTime() <= t - year && d.getTime() > t - 2 * year).length;
  const busiest = months.reduce<Summary['busiest']>((best, m) => (m.added > (best?.added ?? 0) ? { month: m.month, added: m.added } : best), null);
  return {
    total: connections.length,
    first,
    last,
    months,
    last12,
    previous12,
    growth: previous12 ? (last12 - previous12) / previous12 : null,
    perMonth: months.length ? dated.length / months.length : 0,
    busiest,
    companies: top(connections.map((c) => c.company), 10),
    positions: top(connections.map((c) => c.position), 10),
    withCompany: connections.filter((c) => c.company).length,
  };
}
