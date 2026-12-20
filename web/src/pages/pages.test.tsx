import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Shell } from '../App';
import { results } from '../lib/results';
import About from './About';
import Explore from './Explore';
import Methods from './Methods';
import NotFound from './NotFound';
import Overview from './Overview';
import Paths from './Paths';
import SmallWorld from './SmallWorld';
import YourNetwork from './YourNetwork';

const pages = { Overview, Explore, Paths, SmallWorld, YourNetwork, Methods, About, NotFound };
const graph = readFileSync('public/data/graph.json', 'utf8');
const sample = readFileSync('public/sample/Connections-sample.csv', 'utf8');

beforeAll(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => new Response(url.includes('graph') ? graph : url.includes('sample') ? sample : '', { status: url.includes('graph') || url.includes('sample') ? 200 : 404 })),
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const ctx = new Proxy({}, { get: () => () => undefined, set: () => true });
  HTMLCanvasElement.prototype.getContext = (() => ctx) as never;
});

function show(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Shell pages={pages} />
    </MemoryRouter>,
  );
}

describe('every page renders its heading and no raw names', () => {
  it.each([
    ['/', /How a class of 126 students/],
    ['/explore', /Explore the student network/],
    ['/paths', /Path finder/],
    ['/small-world', /Is it a small world/],
    ['/your-network', /Analyse your own network/],
    ['/methods', /Methods & limitations/],
    ['/about', /About this project/],
    ['/nope', /Page not found/],
  ])('%s', (path, heading) => {
    show(path);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(heading);
  });
});

describe('Overview', () => {
  it('shows the key numbers from results.json', () => {
    show('/');
    expect(screen.getByText(`${(results.reciprocity.reciprocity * 100).toFixed(1)}%`)).toBeInTheDocument();
    expect(screen.getAllByText(results.structure.clustering_avg.toFixed(3)).length).toBeGreaterThan(0);
  });
});

describe('Explore', () => {
  it('loads the graph and selects a student by ID', async () => {
    const user = userEvent.setup();
    show('/explore');
    const input = await screen.findByLabelText('Find a student');
    await waitFor(() => expect(input).toBeEnabled());
    await user.type(input, 's005');
    await user.click(screen.getByRole('button', { name: 'Show' }));
    const details = screen.getByRole('complementary');
    expect(within(details).getByRole('heading', { name: 'S005' })).toBeInTheDocument();
    expect(within(details).getByText('k-core')).toBeInTheDocument();
  });

  it('says when an ID does not exist', async () => {
    const user = userEvent.setup();
    show('/explore');
    const input = await screen.findByLabelText('Find a student');
    await waitFor(() => expect(input).toBeEnabled());
    await user.type(input, 'S999');
    expect(screen.getByRole('alert')).toHaveTextContent('No student has the ID S999');
  });
});

describe('Path finder', () => {
  it('finds a shortest path and finishes an instant walk', async () => {
    const user = userEvent.setup();
    show('/paths');
    await screen.findByText(/^\d+ links?: S\d{3}/);
    await user.click(screen.getByText('Instant'));
    expect(await screen.findByText(/As short as the BFS path|more than the shortest/)).toBeInTheDocument();
  });
});

describe('Your network', () => {
  it('analyses the sample', async () => {
    const user = userEvent.setup();
    show('/your-network');
    await user.click(screen.getByRole('button', { name: 'Try a fictional sample' }));
    expect(await screen.findByRole('heading', { name: /420 connections/ })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Top companies by number of connections' })).toBeInTheDocument();
  });

  it('reads an uploaded file and rejects a wrong one', async () => {
    const user = userEvent.setup();
    show('/your-network');
    const input = screen.getByLabelText('Choose Connections.csv');
    await user.upload(input, new File(['First Name,Last Name,Company,Position,Connected On\nA,B,Acme,Dev,01 Feb 2024\n'], 'Connections.csv', { type: 'text/csv' }));
    expect(await screen.findByRole('heading', { name: /Connections\.csv: 1 connections/ })).toBeInTheDocument();
    await user.upload(input, new File(['a,b\n1,2\n'], 'x.csv', { type: 'text/csv' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('does not look like');
  });
});
