// RM text -> integer sen, but only strictly positive finite values count.
// Negative/zero/garbage input yields 0 so it can never reduce a live total.
export function parsePositiveSen(rm: string): number {
  const n = Number.parseFloat(rm);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}
