export function twipsToMm(twips: number): number {
  return round((twips / 1440) * 25.4, 1);
}

export function twipsToPt(twips: number): number {
  return round(twips / 20, 1);
}

export function emuToMm(emu: number): number {
  return round(emu / 36000, 1);
}

export function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** The value that covers the most weight, e.g. the font used by most characters. */
export function dominant<T>(entries: { value: T; weight: number }[]): T | undefined {
  const totals = new Map<string, { value: T; weight: number }>();
  for (const { value, weight } of entries) {
    if (value === undefined) continue;
    const key = JSON.stringify(value);
    const total = totals.get(key);
    if (total) total.weight += weight;
    else totals.set(key, { value, weight });
  }
  return [...totals.values()].sort((a, b) => b.weight - a.weight)[0]?.value;
}
