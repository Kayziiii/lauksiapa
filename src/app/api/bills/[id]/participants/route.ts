import { badRequest, loadBillResponse, notFound, serverError } from "@/lib/api";
import { getBillStore } from "@/lib/store";

export async function POST(request: Request, ctx: RouteContext<"/api/bills/[id]/participants">) {
  const { id } = await ctx.params;
  try {
    const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
    const name = typeof body?.name === "string" ? body.name : "";
    if (!name.trim()) return badRequest("Nama wajib ada");

    const store = getBillStore();
    const participant = await store.upsertParticipant(id, name);
    if (!participant) return notFound();

    const res = await loadBillResponse(id);
    if (!res) return notFound();
    return Response.json({ participant, ...res });
  } catch (e) {
    return serverError(e);
  }
}
