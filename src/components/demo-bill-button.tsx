"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DemoBillButton() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  async function create() {
    setCreating(true);
    try {
      const res = await fetch("/api/bills/sample", { method: "POST" });
      const data = (await res.json()) as { billId?: string };
      if (res.ok && data.billId) {
        router.push(`/b/${data.billId}`);
        return;
      }
    } catch {
      /* fall through to re-enable */
    }
    setCreating(false);
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="h-11 w-full text-sm font-semibold"
      disabled={creating}
      onClick={() => void create()}
    >
      {creating ? (
        <>
          <Loader2 className="animate-spin" /> Mencipta resit contoh…
        </>
      ) : (
        "🍛 Cuba Resit Mamak Contoh (Demo 10 Saat)"
      )}
    </Button>
  );
}
