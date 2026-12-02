import { calculateBill } from "./calc";
import { getBillStore, type BillStore, type BillSnapshot } from "./store";
import type { BillCalculation } from "./types";

export interface BillResponse extends BillSnapshot {
  calc: BillCalculation;
  resetPaidParticipantIds?: string[];
}

export async function loadBillResponse(
  billId: string,
  resetPaidParticipantIds: string[] = [],
): Promise<BillResponse | null> {
  const store = getBillStore();
  const snapshot = await store.getBill(billId);
  if (!snapshot) return null;
  return {
    ...snapshot,
    calc: calculateBill(snapshot.bill, snapshot.items, snapshot.participants, snapshot.claims),
    resetPaidParticipantIds,
  };
}

// A paid participant whose total just increased must re-check their balance —
// their "Dah Bayar" mark is stale. Host is skipped: they paid the cashier.
export async function resetPaidIfTotalIncreased(
  store: BillStore,
  billId: string,
  before: BillSnapshot,
  after: BillSnapshot,
): Promise<string[]> {
  const hostName = after.bill.hostName.trim().toLowerCase();
  const beforeCalc = calculateBill(before.bill, before.items, before.participants, before.claims);
  const afterCalc = calculateBill(after.bill, after.items, after.participants, after.claims);

  const resetIds: string[] = [];
  for (let i = 0; i < after.participants.length; i++) {
    const p = after.participants[i];
    if (!p.isPaid || p.name.trim().toLowerCase() === hostName) continue;
    const beforeTotal =
      beforeCalc.participants.find((x) => x.participantId === p.id)?.totalSen ?? 0;
    const afterTotal = afterCalc.participants.find((x) => x.participantId === p.id)?.totalSen ?? 0;
    if (afterTotal > beforeTotal) {
      await store.setPaid(billId, p.id, false);
      resetIds.push(p.id);
    }
  }
  return resetIds;
}

export function badRequest(message: string) {
  return Response.json({ error: message }, { status: 400 });
}

export function notFound() {
  return Response.json({ error: "Bill tak jumpa" }, { status: 404 });
}

export function serverError(e: unknown) {
  console.error(e);
  return Response.json({ error: "Ada masalah server, cuba lagi" }, { status: 500 });
}
