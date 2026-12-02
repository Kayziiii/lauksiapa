import { serverError } from "@/lib/api";
import { createSampleBill } from "@/lib/sample-bill";
import { getBillStore } from "@/lib/store";

export async function POST() {
  try {
    const bill = await getBillStore().seedBill(createSampleBill());
    return Response.json({ billId: bill.id }, { status: 201 });
  } catch (e) {
    return serverError(e);
  }
}
