// RM text -> integer sen, but only strictly positive finite values count.
// Negative/zero/garbage input yields 0 so it can never reduce a live total.
export function parsePositiveSen(rm: string): number {
  const n = Number.parseFloat(rm);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

// One line item above RM 9,999.99 is almost always a mistyped phone/account
// number pasted into a price field.
export const MAX_ITEM_SEN = 999_999; // RM 9,999.99

export function isPriceOverCap(rm: string): boolean {
  return parsePositiveSen(rm) > MAX_ITEM_SEN;
}
