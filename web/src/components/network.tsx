import { useEffect, useState } from 'react';
import { communityColor, loadGraph, results, type GraphData } from '../lib/results';

const { communities } = results;

export function useGraph() {
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    loadGraph().then(setGraph, (e: Error) => setError(e.message));
  }, []);
  return { graph, error };
}

export function CommunityLegend() {
  const extra = communities.count - 3;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Community colours">
      {communities.sizes.slice(0, 3).map((size, c) => (
        <li key={c} className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full" style={{ background: communityColor(c) }} aria-hidden="true" />
          Community {c + 1} ({size} students)
        </li>
      ))}
      {extra > 0 && (
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full" style={{ background: 'var(--series-other)' }} aria-hidden="true" />
          {extra} smaller communities
        </li>
      )}
    </ul>
  );
}
