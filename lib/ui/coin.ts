/** The loonie's outline: 11 slightly curved sides with a corner at the top. */
export const COIN_SIDES = 11;

const corner = (center: number, radius: number, k: number): string => {
  const angle = -Math.PI / 2 + (k * 2 * Math.PI) / COIN_SIDES;
  return `${(center + radius * Math.cos(angle)).toFixed(2)} ${(center + radius * Math.sin(angle)).toFixed(2)}`;
};

/** SVG path of the coin's edge, closed, for a square viewBox. */
export const coinPath = (center: number, radius: number): string => {
  let d = `M${corner(center, radius, 0)}`;
  for (let k = 0; k < COIN_SIDES; k += 1) {
    d += `Q${corner(center, radius * 1.012, k + 0.5)} ${corner(center, radius, k + 1)}`;
  }
  return `${d}Z`;
};

/** SVG path for the rim marks from `from` up to (not including) `to`, out of `total`. */
export const rimMarks = (
  center: number,
  inner: number,
  outer: number,
  total: number,
  from: number,
  to: number,
): string => {
  let d = '';
  for (let i = from; i < to; i += 1) {
    const angle = -Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / total;
    const at = (r: number): string =>
      `${(center + r * Math.cos(angle)).toFixed(2)} ${(center + r * Math.sin(angle)).toFixed(2)}`;
    d += `M${at(inner)}L${at(outer)}`;
  }
  return d;
};

/** Water level as a 0-1 share; anything above empty or below full stays visibly so. */
export const waterLevel = (fraction: number): number => {
  if (!Number.isFinite(fraction) || fraction <= 0) return 0;
  if (fraction >= 1) return 1;
  return Math.min(Math.max(fraction, 0.06), 0.94);
};
