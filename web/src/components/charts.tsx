/** Small SVG charts: one axis each, thin marks, recessive grid, a hover readout and a table view. */
import { useId, useState, type ReactNode } from 'react';

const fmt = new Intl.NumberFormat('en', { maximumSignificantDigits: 3 });
const exact = new Intl.NumberFormat('en');
/** Counts exactly (100,324); other values to 3 significant digits. */
export const num = (v: number) => (Number.isInteger(v) ? exact.format(v) : fmt.format(v));
export const pValue = (p: number, floor = 0.001) => (p < floor ? `< ${floor}` : p.toPrecision(2));
export const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits)}%`;

interface Frame {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const FRAME: Frame = { width: 640, height: 300, left: 52, right: 16, top: 14, bottom: 40 };

function ticksLinear(min: number, max: number, count = 5): number[] {
  const span = max - min || 1;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ?? mag * 10;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toPrecision(12));
  return out;
}

function ticksLog(min: number, max: number): number[] {
  const out = [];
  for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) out.push(10 ** e);
  return out.filter((t) => t >= min / 1.0001 && t <= max * 1.0001);
}

const superscript = (e: number) => String(e).replace(/-/g, '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]);
const logLabel = (v: number) => (v >= 1 && v <= 1000 ? String(v) : `10${superscript(Math.round(Math.log10(v)))}`);

export function ChartCard({ title, description, children, table }: { title: string; description?: ReactNode; children: ReactNode; table?: ReactNode }) {
  return (
    <figure className="card min-w-0">
      <figcaption>
        <h2 className="text-base font-bold tracking-tight">{title}</h2>
        {description && <p className="muted mt-1 text-sm">{description}</p>}
      </figcaption>
      <div className="mt-3">{children}</div>
      {table && (
        <details className="mt-3 text-sm">
          <summary className="link cursor-pointer">Show the data as a table</summary>
          <div className="mt-2 max-h-72 overflow-auto">{table}</div>
        </details>
      )}
    </figure>
  );
}

function Tooltip({ x, y, frame, children }: { x: number; y: number; frame: Frame; children: ReactNode }) {
  const left = `${(x / frame.width) * 100}%`;
  const top = `${(y / frame.height) * 100}%`;
  const flip = x > frame.width * 0.6;
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md dark:border-slate-700 dark:bg-slate-900"
      style={{ left, top, transform: `translate(${flip ? 'calc(-100% - 10px)' : '10px'}, -110%)` }}
    >
      {children}
    </div>
  );
}

export interface Series {
  name: string;
  color: string;
  points: [number, number][];
  dashed?: boolean;
}

/** Line/dot chart with optional log axes. */
export function XYChart({
  series,
  xLabel,
  yLabel,
  logX,
  logY,
  dots = true,
  label,
  formatX = num,
  formatY = num,
}: {
  series: Series[];
  xLabel: string;
  yLabel: string;
  logX?: boolean;
  logY?: boolean;
  dots?: boolean;
  label: string;
  formatX?: (v: number) => string;
  formatY?: (v: number) => string;
}) {
  const f = FRAME;
  const all = series.flatMap((s) => s.points);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = logY ? [Math.min(...ys), Math.max(...ys)] : [Math.min(0, ...ys), Math.max(...ys)];
  const sx = (v: number) => f.left + ((logX ? Math.log10(v) - Math.log10(x0) : v - x0) / ((logX ? Math.log10(x1) - Math.log10(x0) : x1 - x0) || 1)) * (f.width - f.left - f.right);
  const sy = (v: number) => f.height - f.bottom - ((logY ? Math.log10(v) - Math.log10(y0) : v - y0) / ((logY ? Math.log10(y1) - Math.log10(y0) : y1 - y0) || 1)) * (f.height - f.top - f.bottom);
  const xt = logX ? ticksLog(x0, x1) : ticksLinear(x0, x1);
  const yt = logY ? ticksLog(y0, y1) : ticksLinear(y0, y1);
  const [hover, setHover] = useState<{ s: number; i: number } | null>(null);

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * f.width;
    const py = ((e.clientY - box.top) / box.height) * f.height;
    let best: { s: number; i: number; d: number } | null = null;
    series.forEach((s, si) =>
      s.points.forEach((p, i) => {
        const d = Math.hypot(sx(p[0]) - px, sy(p[1]) - py);
        if (!best || d < best.d) best = { s: si, i, d };
      }),
    );
    const b = best as { s: number; i: number; d: number } | null;
    setHover(b && b.d < 40 ? { s: b.s, i: b.i } : null);
  }

  const hp = hover && series[hover.s].points[hover.i];
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${f.width} ${f.height}`} className="h-auto w-full touch-none select-none" role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <g className="text-slate-200 dark:text-slate-800" stroke="currentColor">
          {yt.map((t) => (
            <line key={t} x1={f.left} x2={f.width - f.right} y1={sy(t)} y2={sy(t)} />
          ))}
        </g>
        <g className="fill-slate-500 text-[11px] dark:fill-slate-400">
          {yt.map((t) => (
            <text key={t} x={f.left - 6} y={sy(t)} textAnchor="end" dominantBaseline="middle">
              {logY ? logLabel(t) : formatY(t)}
            </text>
          ))}
          {xt.map((t) => (
            <text key={t} x={sx(t)} y={f.height - f.bottom + 16} textAnchor="middle">
              {logX ? logLabel(t) : formatX(t)}
            </text>
          ))}
          <text x={(f.left + f.width - f.right) / 2} y={f.height - 4} textAnchor="middle">
            {xLabel}
          </text>
          <text x={12} y={(f.top + f.height - f.bottom) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(f.top + f.height - f.bottom) / 2})`}>
            {yLabel}
          </text>
        </g>
        <line x1={f.left} x2={f.width - f.right} y1={f.height - f.bottom} y2={f.height - f.bottom} className="stroke-slate-400 dark:stroke-slate-600" />
        {series.map((s) => (
          <g key={s.name}>
            <polyline fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? '6 4' : undefined} points={s.points.map((p) => `${sx(p[0])},${sy(p[1])}`).join(' ')} />
            {dots && !s.dashed && s.points.map((p, i) => <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={3} fill={s.color} stroke="var(--color-white, #fff)" strokeWidth={1} className="dark:stroke-slate-900" />)}
          </g>
        ))}
        {hp && <circle cx={sx(hp[0])} cy={sy(hp[1])} r={6} fill="none" stroke={series[hover!.s].color} strokeWidth={2} />}
      </svg>
      {hp && (
        <Tooltip x={sx(hp[0])} y={sy(hp[1])} frame={f}>
          <span className="font-semibold">{series[hover!.s].name}</span>: {xLabel} {formatX(hp[0])}, {yLabel} {formatY(hp[1])}
        </Tooltip>
      )}
      {series.length > 1 && <Legend items={series.map((s) => ({ name: s.name, color: s.color, dashed: s.dashed }))} />}
    </div>
  );
}

export function Legend({ items }: { items: { name: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {items.map((i) => (
        <li key={i.name} className="flex items-center gap-1.5">
          <svg width="18" height="8" aria-hidden="true">
            <line x1="1" x2="17" y1="4" y2="4" stroke={i.color} strokeWidth="3" strokeDasharray={i.dashed ? '4 3' : undefined} strokeLinecap="round" />
          </svg>
          {i.name}
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars over numeric bins or categories; several series are drawn side by side. */
export function Bars({
  labels,
  series,
  xLabel,
  yLabel,
  label,
  formatY = num,
  marker,
}: {
  labels: string[];
  series: { name: string; color: string; values: number[] }[];
  xLabel: string;
  yLabel: string;
  label: string;
  formatY?: (v: number) => string;
  marker?: { index: number; label: string };
}) {
  const f = FRAME;
  const max = Math.max(...series.flatMap((s) => s.values), 0) || 1;
  const yt = ticksLinear(0, max);
  const top = Math.max(max, yt[yt.length - 1]);
  const sy = (v: number) => f.height - f.bottom - (v / top) * (f.height - f.top - f.bottom);
  const band = (f.width - f.left - f.right) / labels.length;
  const inner = Math.max(1, (band - 2) / series.length);
  const [hover, setHover] = useState<{ s: number; i: number } | null>(null);
  const step = Math.ceil(labels.length / 10);
  const id = useId();
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${f.width} ${f.height}`} className="h-auto w-full select-none" role="img" aria-label={label} onPointerLeave={() => setHover(null)}>
        <g className="text-slate-200 dark:text-slate-800" stroke="currentColor">
          {yt.map((t) => (
            <line key={t} x1={f.left} x2={f.width - f.right} y1={sy(t)} y2={sy(t)} />
          ))}
        </g>
        <g className="fill-slate-500 text-[11px] dark:fill-slate-400">
          {yt.map((t) => (
            <text key={t} x={f.left - 6} y={sy(t)} textAnchor="end" dominantBaseline="middle">
              {formatY(t)}
            </text>
          ))}
          {labels.map((l, i) =>
            i % step === 0 ? (
              <text key={i} x={f.left + band * i + band / 2} y={f.height - f.bottom + 16} textAnchor="middle">
                {l}
              </text>
            ) : null,
          )}
          <text x={(f.left + f.width - f.right) / 2} y={f.height - 4} textAnchor="middle">
            {xLabel}
          </text>
          <text x={12} y={(f.top + f.height - f.bottom) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(f.top + f.height - f.bottom) / 2})`}>
            {yLabel}
          </text>
        </g>
        {series.map((s, si) =>
          s.values.map((v, i) => {
            const x = f.left + band * i + 1 + inner * si;
            const h = f.height - f.bottom - sy(v);
            return (
              <g key={`${id}-${si}-${i}`} onPointerEnter={() => setHover({ s: si, i })}>
                <rect x={f.left + band * i} y={f.top} width={band} height={f.height - f.top - f.bottom} fill="transparent" />
                {v > 0 && <path d={roundedTop(x, sy(v), Math.max(inner - 1, 1), h)} fill={s.color} opacity={hover && (hover.i !== i || hover.s !== si) ? 0.55 : 1} />}
              </g>
            );
          }),
        )}
        <line x1={f.left} x2={f.width - f.right} y1={f.height - f.bottom} y2={f.height - f.bottom} className="stroke-slate-400 dark:stroke-slate-600" />
        {marker && (
          <g>
            <line x1={f.left + band * marker.index + band / 2} x2={f.left + band * marker.index + band / 2} y1={f.top} y2={f.height - f.bottom} stroke="currentColor" strokeDasharray="4 3" className="text-slate-700 dark:text-slate-300" />
            <text
              x={f.left + band * marker.index + band / 2 + (marker.index > labels.length / 2 ? -4 : 4)}
              y={f.top + 10}
              textAnchor={marker.index > labels.length / 2 ? 'end' : 'start'}
              className="fill-slate-700 text-[11px] font-semibold dark:fill-slate-200"
            >
              {marker.label}
            </text>
          </g>
        )}
      </svg>
      {hover && (
        <Tooltip x={f.left + band * hover.i + band / 2} y={sy(series[hover.s].values[hover.i])} frame={f}>
          {series.length > 1 && <span className="font-semibold">{series[hover.s].name}: </span>}
          {labels[hover.i]} → {formatY(series[hover.s].values[hover.i])}
        </Tooltip>
      )}
      {series.length > 1 && <Legend items={series} />}
    </div>
  );
}

function roundedTop(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** Horizontal bars with the value written at the end: for ranked categories with long names. */
export function RankBars({ items, color = 'var(--series-1)', format = num, label }: { items: { name: string; value: number }[]; color?: string; format?: (v: number) => string; label: string }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ol className="space-y-1.5" aria-label={label}>
      {items.map((i) => (
        <li key={i.name} className="grid grid-cols-[minmax(0,10rem)_1fr] items-center gap-2 text-sm sm:grid-cols-[minmax(0,14rem)_1fr]">
          <span className="truncate" title={i.name}>
            {i.name}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 rounded-r" style={{ width: `${(i.value / max) * 100}%`, minWidth: 2, background: color }} />
            <span className="num shrink-0 text-xs font-semibold">{format(i.value)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Stat({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div className="card">
      <p className="muted text-xs font-semibold tracking-wide uppercase">{label}</p>
      <p className="num mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{value}</p>
      {note && <p className="muted mt-1 text-xs">{note}</p>}
    </div>
  );
}
