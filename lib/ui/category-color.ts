// Category chips get color from the existing 6-hue chart palette
// (app/globals.css --chart-1..6), hashed by name — no new design tokens,
// and no per-category color stored anywhere in the data model.
const SLOTS = 6;

const categorySlot = (name: string): number => {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return hash % SLOTS;
};

export const categoryColorVar = (name: string): string => `var(--chart-${categorySlot(name) + 1})`;

/** What charts call the categories past the ones they can show. Not "Other",
 * which is a starter category people really use. */
export const REMAINDER_LABEL = 'Everything else';

/**
 * Colors for the categories in one chart. Each keeps its own color from chart
 * to chart, moving to the next free one only when two in the same chart clash.
 */
export const assignCategoryColors = (names: string[]): Map<string, string> => {
  const taken = new Set<number>();
  const colors = new Map<string, string>();
  for (const name of [...new Set(names)].sort()) {
    let slot = categorySlot(name);
    for (let i = 0; i < SLOTS && taken.has(slot); i += 1) slot = (slot + 1) % SLOTS;
    taken.add(slot);
    colors.set(name, `var(--chart-${slot + 1})`);
  }
  return colors;
};
