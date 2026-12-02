import type {
  Bill,
  BillCalculation,
  BillClaim,
  BillItem,
  BillParticipant,
  ItemStatus,
  ParticipantBreakdown,
} from "./types";

export function formatRM(sen: number): string {
  const sign = sen < 0 ? "-" : "";
  const abs = Math.abs(Math.round(sen));
  return `${sign}RM ${(abs / 100).toFixed(2)}`;
}

// Split totalSen into n shares; leftover sen go to the first shares so the
// parts always sum back to exactly totalSen.
function splitEvenly(totalSen: number, n: number): number[] {
  const base = Math.floor(totalSen / n);
  const rem = totalSen - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
}

const bpsToSen = (sen: number, bps: number) => Math.round((sen * bps) / 10000);

export function calculateBill(
  bill: Bill,
  items: BillItem[],
  participants: BillParticipant[],
  claims: BillClaim[],
): BillCalculation {
  const itemIds = new Set(items.map((i) => i.id));
  const participantIds = new Set(participants.map((p) => p.id));
  const claimsByItem = new Map<string, BillClaim[]>();
  for (const c of claims) {
    if (!itemIds.has(c.itemId) || !participantIds.has(c.participantId)) continue;
    const list = claimsByItem.get(c.itemId) ?? [];
    list.push(c);
    claimsByItem.set(c.itemId, list);
  }

  const sortedItems = [...items].sort((a, b) => a.sortOrder - b.sortOrder);
  const itemAlloc = new Map<string, Map<string, number>>(); // itemId -> participantId -> sen
  const itemStatus: ItemStatus[] = [];
  let itemsSubtotalSen = 0;

  for (const item of sortedItems) {
    itemsSubtotalSen += item.totalPriceSen;
    const claimsForItem = (claimsByItem.get(item.id) ?? []).filter((c) => c.qtyClaimed > 0);
    const alloc = new Map<string, number>();

    if (claimsForItem.length > 0 && (item.isShared || item.qty === 1)) {
      // Kongsi (or 2+ people wanting the same single item): equal split.
      const claimers = [...new Map(claimsForItem.map((c) => [c.participantId, c])).values()];
      const shares = splitEvenly(item.totalPriceSen, claimers.length);
      claimers.forEach((c, i) => alloc.set(c.participantId, shares[i]));
    } else {
      // Personal multi-qty: each claimed unit costs floor(total/qty) sen,
      // with leftover sen attached to the earliest units.
      const unitSen = Math.floor(item.totalPriceSen / item.qty);
      const extraSen = item.totalPriceSen - unitSen * item.qty;
      let unitCursor = 0;
      let claimedUnits = 0;
      for (const c of claimsForItem) {
        const take = Math.min(c.qtyClaimed, item.qty - claimedUnits);
        if (take <= 0) continue;
        let sen = 0;
        for (let u = 0; u < take; u++) {
          sen += unitSen + (unitCursor < extraSen ? 1 : 0);
          unitCursor++;
        }
        alloc.set(c.participantId, (alloc.get(c.participantId) ?? 0) + sen);
        claimedUnits += take;
      }
    }

    itemAlloc.set(item.id, alloc);
    const allocatedSen = [...alloc.values()].reduce((a, b) => a + b, 0);
    const claimedQty =
      item.isShared || item.qty === 1
        ? Math.min(alloc.size, item.qty)
        : [...alloc.keys()].length > 0
          ? claimsForItem.reduce((sum, c) => sum + Math.min(c.qtyClaimed, item.qty), 0)
          : 0;
    itemStatus.push({
      itemId: item.id,
      claimedQty,
      remainingQty: Math.max(item.qty - claimedQty, 0),
      unclaimedSen: item.totalPriceSen - allocatedSen,
    });
  }

  const participantBreakdowns: ParticipantBreakdown[] = participants.map((p) => {
    const perItem: Record<string, number> = {};
    let subtotalSen = 0;
    for (const item of sortedItems) {
      const sen = itemAlloc.get(item.id)?.get(p.id) ?? 0;
      if (sen > 0) {
        perItem[item.id] = sen;
        subtotalSen += sen;
      }
    }
    const serviceChargeSen = bpsToSen(subtotalSen, bill.serviceChargeBps);
    const sstSen = bpsToSen(subtotalSen, bill.sstBps);
    return {
      participantId: p.id,
      name: p.name,
      isPaid: p.isPaid,
      itemSen: perItem,
      subtotalSen,
      serviceChargeSen,
      sstSen,
      totalSen: subtotalSen + serviceChargeSen + sstSen,
    };
  });

  const serviceChargeTotalSen = bpsToSen(itemsSubtotalSen, bill.serviceChargeBps);
  const sstTotalSen = bpsToSen(itemsSubtotalSen, bill.sstBps);
  const claimedTotalSen = participantBreakdowns.reduce((a, b) => a + b.subtotalSen, 0);

  return {
    claimedTotalSen,
    grandTotalSen: itemsSubtotalSen + serviceChargeTotalSen + sstTotalSen,
    unclaimedTotalSen: itemStatus.reduce((a, b) => a + b.unclaimedSen, 0),
    serviceChargeTotalSen,
    sstTotalSen,
    itemsSubtotalSen,
    participants: participantBreakdowns,
    items: itemStatus,
  };
}
