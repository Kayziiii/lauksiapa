import { badRequest, loadBillResponse, notFound, serverError } from "@/lib/api";
import { getBillStore } from "@/lib/store";

export async function POST(request: Request, ctx: RouteContext<"/api/bills/[id]/pay">) {
  const { id } = await ctx.params;
  try {
    const body = (await request.json().catch(() => null)) as { participantId?: unknown } | null;
    const participantId = typeof body?.participantId === "string" ? body.participantId : "";
    if (!participantId) return badRequest("participantId wajib ada");

    const participant = await getBillStore().togglePaid(id, participantId);
    if (!participant) return notFound();

    const res = await loadBillResponse(id);
    if (!res) return notFound();
    return Response.json(res);
  } catch (e) {
    return serverError(e);
  }
}
