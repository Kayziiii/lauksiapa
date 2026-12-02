import { badRequest, loadBillResponse, notFound, serverError } from "@/lib/api";
import { getBillStore } from "@/lib/store";

interface ClaimBody {
  itemId?: unknown;
  participantId?: unknown;
  qtyClaimed?: unknown;
  toggleShared?: unknown;
}

export async function POST(request: Request, ctx: RouteContext<"/api/bills/[id]/claim">) {
  const { id } = await ctx.params;
  try {
    const body = (await request.json().catch(() => null)) as ClaimBody | null;
    const itemId = typeof body?.itemId === "string" ? body.itemId : "";
    const participantId = typeof body?.participantId === "string" ? body.participantId : "";
    if (!itemId || !participantId) return badRequest("itemId dan participantId wajib ada");

    const store = getBillStore();
    const snapshot = await store.getBill(id);
    if (!snapshot) return notFound();
    const item = snapshot.items.find((i) => i.id === itemId);
    if (!item) return badRequest("Item tak jumpa");
    if (!snapshot.participants.some((p) => p.id === participantId)) {
      return badRequest("Participant tak jumpa");
    }

    if (body?.toggleShared === true) {
      await store.updateItems(id, snapshot.items.map((i) =>
        i.id === itemId ? { ...i, isShared: !i.isShared } : i,
      ));
    } else {
      const qty = typeof body?.qtyClaimed === "number" && Number.isFinite(body.qtyClaimed)
        ? Math.round(body.qtyClaimed)
        : NaN;
      if (qty < 0) return badRequest("qtyClaimed tak sah");
      await store.upsertClaim(id, itemId, participantId, qty);
    }

    const res = await loadBillResponse(id);
    if (!res) return notFound();
    return Response.json(res);
  } catch (e) {
    return serverError(e);
  }
}
