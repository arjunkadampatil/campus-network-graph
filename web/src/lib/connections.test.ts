import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseConnections, parseDate, summarise } from './connections';

const sample = readFileSync('public/sample/Connections-sample.csv', 'utf8');
const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe('parseDate', () => {
  it.each([
    ['15 Mar 2024', '2024-03-15'],
    ['5 Sept 2023', '2023-09-05'],
    ['01-Jan-2025', '2025-01-01'],
    ['2024-02-29', '2024-02-29'],
    ['31/12/2022', '2022-12-31'],
  ])('%s', (text, iso) => expect(parseDate(text)).toEqual(d(iso)));

  it.each(['', 'yesterday', '31 Feb 2024', '2023-02-29', '15 Foo 2024'])('rejects %j', (text) => expect(parseDate(text)).toBeNull());
});

describe('parseConnections', () => {
  it('skips the Notes preamble and reads the sample', () => {
    const r = parseConnections(sample);
    expect(r.connections).toHaveLength(420);
    expect(r.undated).toBe(0);
    expect(r.connections[0]).toEqual({ company: '', position: 'Research Intern', connectedOn: d('2026-11-29') });
  });

  it('handles a BOM, CRLF, quoted commas, empty rows and a missing date', () => {
    const csv = '\uFEFFFirst Name,Last Name,URL,Email Address,Company,Position,Connected On\r\nA,B,,,"Acme, Inc.",Engineer,01 Feb 2024\r\n,,,,,,\r\nC,D,,,Acme,"Lead, Data",\r\n';
    const r = parseConnections(csv);
    expect(r.connections).toEqual([
      { company: 'Acme, Inc.', position: 'Engineer', connectedOn: d('2024-02-01') },
      { company: 'Acme', position: 'Lead, Data', connectedOn: null },
    ]);
    expect(r.skipped + r.connections.length).toBeGreaterThanOrEqual(2);
    expect(r.undated).toBe(1);
  });

  it('rejects files that are not connection exports', () => {
    expect(() => parseConnections('name,score\nx,1')).toThrow(/does not look like/);
  });
});

describe('summarise', () => {
  const at = (iso: string, company = '', position = '') => ({ company, position, connectedOn: d(iso) });

  it('builds a gap-free monthly timeline with running totals', () => {
    const s = summarise([at('2024-01-10'), at('2024-03-02'), at('2024-03-20')]);
    expect(s.months).toEqual([
      { month: '2024-01', added: 1, total: 1 },
      { month: '2024-02', added: 0, total: 1 },
      { month: '2024-03', added: 2, total: 3 },
    ]);
    expect(s.busiest).toEqual({ month: '2024-03', added: 2 });
    expect(s.perMonth).toBe(1);
  });

  it('compares the last 12 months with the 12 before', () => {
    const s = summarise([at('2023-03-01'), at('2023-06-01'), at('2024-03-01'), at('2024-04-01'), at('2024-05-01')], d('2024-06-01'));
    expect(s.last12).toBe(3);
    expect(s.previous12).toBe(2);
    expect(s.growth).toBeCloseTo(0.5);
  });

  it('counts companies and positions ignoring case and spacing', () => {
    const s = summarise([at('2024-01-01', 'Acme', 'SWE'), at('2024-01-02', 'acme ', 'swe'), at('2024-01-03', 'Beta', ''), at('2024-01-04')]);
    expect(s.companies).toEqual([{ name: 'Acme', count: 2 }, { name: 'Beta', count: 1 }]);
    expect(s.positions).toEqual([{ name: 'SWE', count: 2 }]);
    expect(s.withCompany).toBe(3);
  });

  it('copes with no dates at all', () => {
    const s = summarise([{ company: 'X', position: '', connectedOn: null }]);
    expect(s.months).toEqual([]);
    expect(s.growth).toBeNull();
    expect(s.busiest).toBeNull();
  });

  it('summarises the sample', () => {
    const s = summarise(parseConnections(sample).connections);
    expect(s.total).toBe(420);
    expect(s.months.at(-1)!.total).toBe(420);
    expect(s.companies.length).toBeGreaterThan(3);
  });
});
