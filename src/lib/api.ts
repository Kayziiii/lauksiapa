import { calculateBill } from "./calc";
import { getBillStore } from "./store";
import type { BillSnapshot } from "./store";

export interface BillResponse extends BillSnapshot {
  calc: ReturnType<typeof calculateBill>;
}

export async function loadBillResponse(billId: string): Promise<BillResponse | null> {
  const store = getBillStore();
  const snapshot = await store.getBill(billId);
  if (!snapshot) return null;
  return {
    ...snapshot,
    calc: calculateBill(snapshot.bill, snapshot.items, snapshot.participants, snapshot.claims),
  };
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
