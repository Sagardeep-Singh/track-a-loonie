/** The loonie's outline: 11 straight sides with a corner at the top. */
export const RING_SIDES = 11;

/** SVG path of the closed outline, clockwise from the top corner. */
export const ringPath = (center: number, radius: number): string => {
  const corners = Array.from({ length: RING_SIDES }, (_, k) => {
    const angle = -Math.PI / 2 + (k * 2 * Math.PI) / RING_SIDES;
    return `${(center + radius * Math.cos(angle)).toFixed(2)} ${(center + radius * Math.sin(angle)).toFixed(2)}`;
  });
  return `M${corners.join('L')}Z`;
};

/** Line thickness in a 100-wide viewBox: small rings need a heavier line to read. */
export const ringStroke = (size: number): number => (size >= 150 ? 7.6 : size >= 60 ? 11.5 : 17);

/** How much of the outline to fill, 0 to 100. Anything past full stays full. */
export const ringFill = (share: number): number =>
  Number.isFinite(share) ? Math.min(Math.max(share, 0), 1) * 100 : 0;
