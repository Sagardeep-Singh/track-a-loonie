export type LineSeries = {
  name: string;
  /** CSS color, e.g. `var(--sky)` */
  color: string;
  /** one value per label; null leaves a gap at the start or end */
  values: (number | null)[];
};

type Point = { x: number; y: number };

/** `-40000` to `-$40k`, so ticks stay short beside the plot. */
const tickLabel = (value: number): string => {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  return abs >= 1000 ? `${sign}$${Math.round(abs / 1000)}k` : `${sign}$${Math.round(abs)}`;
};

const straightPath = (points: Point[]): string =>
  points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');

/**
 * Monotone cubic (Fritsch-Carlson) through each point, not a naive
 * Catmull-Rom spline: every point is a real month, so the curve must never dip
 * past its neighbors and imply a value that wasn't reported.
 */
const smoothPath = (points: Point[]): string => {
  const n = points.length;
  if (n < 3) return straightPath(points);

  const d = points.slice(1).map((next, i) => (next.y - points[i].y) / (next.x - points[i].x));
  const slope = points.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    return d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  });

  let path = `M${points[0].x},${points[0].y}`;
  for (let i = 0; i < n - 1; i += 1) {
    const from = points[i];
    const to = points[i + 1];
    const dx = (to.x - from.x) / 3;
    path += ` C${from.x + dx},${from.y + slope[i] * dx} ${to.x - dx},${to.y - slope[i + 1] * dx} ${to.x},${to.y}`;
  }
  return path;
};

/** Most labels that fit side by side: on a phone, and from `sm` up. */
const PHONE_LABELS = 6;
const WIDE_LABELS = 12;

/**
 * Values over time as lines on one dollar scale that always includes 0. Only
 * the lines are SVG and stretch with the card: every label is plain text, so it
 * stays 12px on a phone instead of shrinking with the drawing.
 */
export const LineChart = ({
  labels,
  series,
  label,
  formatValue,
  smooth = false,
}: {
  labels: string[];
  series: LineSeries[];
  /** accessible name, e.g. "TFSA balance by month" */
  label: string;
  formatValue: (value: number) => string;
  smooth?: boolean;
}): React.ReactElement => {
  const values = series.flatMap((s) => s.values).filter((v) => v !== null);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  // a flat line at 0 still needs a scale to sit on
  const span = max - min || 1;
  const count = labels.length;
  const x = (i: number): number => (count > 1 ? (i / (count - 1)) * 100 : 50);
  const y = (value: number): number => ((max - value) / span) * 100;
  const ticks = min < 0 && max > 0 ? [max, 0, min] : [max, (max + min) / 2, min];

  const phoneEvery = Math.ceil(count / PHONE_LABELS);
  const wideEvery = Math.ceil(count / WIDE_LABELS);

  return (
    <div role="img" aria-label={label} className="text-ink-muted relative h-[190px] text-xs">
      {ticks.map((tick, i) => (
        <div
          key={i}
          className="absolute right-0 left-0 flex h-0 items-center gap-2"
          style={{ top: `calc(8px + (100% - 40px) * ${y(tick) / 100})` }}
        >
          <span className="font-money w-10 shrink-0 text-right">{tickLabel(tick)}</span>
          <span className="bg-line h-px flex-1" />
        </div>
      ))}
      <div className="absolute top-2 right-5 bottom-8 left-16">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 size-full overflow-visible"
        >
          {series.map((s) => {
            const points = s.values.flatMap((v, i) => (v === null ? [] : [{ x: x(i), y: y(v) }]));
            return (
              <path
                key={s.name}
                d={smooth ? smoothPath(points) : straightPath(points)}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
        {series.map((s) => {
          const last = s.values.findLastIndex((v) => v !== null);
          if (last === -1) return null;
          return (
            <span
              key={s.name}
              className="border-paper-raised absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
              style={{ left: `${x(last)}%`, top: `${y(s.values[last]!)}%`, background: s.color }}
            />
          );
        })}
        {labels.map((text, i) => {
          const fromEnd = count - 1 - i;
          const visibility =
            fromEnd % phoneEvery === 0
              ? 'block'
              : fromEnd % wideEvery === 0
                ? 'hidden sm:block'
                : 'hidden';
          return (
            <span
              key={i}
              className={`absolute top-full mt-2.5 -translate-x-1/2 whitespace-nowrap ${visibility}`}
              style={{ left: `${x(i)}%` }}
            >
              {text}
            </span>
          );
        })}
        {/* hover targets: one full-height column per month */}
        {labels.map((text, i) => (
          <span
            key={i}
            className="absolute inset-y-0 -translate-x-1/2"
            style={{ left: `${x(i)}%`, width: `${100 / Math.max(count, 1)}%` }}
            title={series
              .filter((s) => s.values[i] !== null)
              .map((s) => `${text} ${s.name}: ${formatValue(s.values[i]!)}`)
              .join('\n')}
          />
        ))}
      </div>
    </div>
  );
};
