"use client";

import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "cn";
import { computeBnmRoundingSen, formatRM } from "@/lib/calc";
import { isPriceOverCap, parsePositiveSen } from "@/lib/parse-sen";
import type { Bill, BillClaim, BillItem, BillParticipant } from "@/lib/types";

interface EditDraftItem extends Partial<BillItem> {
  name: string;
  qty: number;
  rm: string;
  isShared: boolean;
}

interface EditBillSheetProps {
  bill: Bill;
  items: BillItem[];
  claims: BillClaim[];
  participants: BillParticipant[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (patch: {
    restaurantName?: string;
    serviceChargeBps?: number;
    sstBps?: number;
    roundingSen?: number;
    items: BillItem[];
  }) => Promise<boolean>;
}

function toDraft(items: BillItem[]): EditDraftItem[] {
  return items.map((it) => ({
    id: it.id,
    name: it.name,
    qty: it.qty,
    rm: (it.totalPriceSen / 100).toFixed(2),
    isShared: it.isShared,
    sortOrder: it.sortOrder,
  }));
}

export function EditBillSheet({ bill, items, claims, participants, open, onOpenChange, onSave }: EditBillSheetProps) {
  // key on open so a fresh draft state is created each time the sheet opens
  return open ? (
    <EditBillSheetInner
      key={`${bill.id}-${items.length}-${items[0]?.id ?? ""}`}
      bill={bill}
      items={items}
      claims={claims}
      participants={participants}
      onOpenChange={onOpenChange}
      onSave={onSave}
    />
  ) : null;
}

function EditBillSheetInner({
  bill,
  items,
  claims,
  participants,
  onOpenChange,
  onSave,
}: Omit<EditBillSheetProps, "open">) {
  // Rendered only when open=true; closing unmounts this tree entirely.
  const open = true;
  const [restaurantName, setRestaurantName] = useState(bill.restaurantName);
  const [serviceChargeBps, setServiceChargeBps] = useState(bill.serviceChargeBps);
  const [sstBps, setSstBps] = useState(bill.sstBps);
  const [roundingSen, setRoundingSen] = useState(bill.roundingSen ?? 0);
  const [draftItems, setDraftItems] = useState<EditDraftItem[]>(toDraft(items));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);

  // Over-cap rows excluded so typos never inflate the live subtotal.
  const itemsSubtotalSen = draftItems.reduce(
    (sum, it) => sum + (isPriceOverCap(it.rm) ? 0 : parsePositiveSen(it.rm)),
    0,
  );
  const scSen = Math.round((itemsSubtotalSen * serviceChargeBps) / 10000);
  const sstSen = Math.round((itemsSubtotalSen * sstBps) / 10000);

  function updateDraft(idx: number, patch: Partial<EditDraftItem>) {
    setDraftItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function rowIsInvalid(it: EditDraftItem): boolean {
    const filled = it.name.trim() !== "" || it.rm.trim() !== "";
    return filled && (!it.name.trim() || parsePositiveSen(it.rm) <= 0);
  }

  function claimerNamesFor(itemId: string | undefined): string[] {
    if (!itemId) return [];
    return claims
      .filter((c) => c.itemId === itemId && c.qtyClaimed > 0)
      .map((c) => participants.find((p) => p.id === c.participantId)?.name ?? "?");
  }

  async function save() {
    const payloadItems = draftItems
      .filter((it) => it.name.trim() || it.rm.trim())
      .map((it, i) => ({
        id: it.id ?? "",
        billId: bill.id,
        name: it.name.trim(),
        qty: it.qty,
        totalPriceSen: parsePositiveSen(it.rm),
        isShared: it.isShared,
        sortOrder: i,
      }))
      .filter((it) => it.name !== "" && it.totalPriceSen > 0);
    if (draftItems.some(rowIsInvalid) || payloadItems.length === 0) {
      setError("Harga setiap lauk/air mesti lebih daripada RM 0.00 (dan ada nama).");
      return;
    }
    if (draftItems.some((it) => isPriceOverCap(it.rm))) {
      setError("Harga sebaris maksimum RM 9,999.99 — semak kalau tertype no. akaun/telefon.");
      return;
    }
    setError("");
    setSaving(true);
    const ok = await onSave({
      restaurantName: restaurantName.trim() || bill.restaurantName,
      serviceChargeBps,
      sstBps,
      roundingSen,
      items: payloadItems,
    });
    setSaving(false);
    // Stay open on failure so the host's edits aren't thrown away.
    if (ok) onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto flex max-h-[88dvh] max-w-md flex-col gap-0 overflow-hidden p-0"
      >
        <SheetHeader className="shrink-0 border-b border-dashed px-4 py-3.5 pr-14">
          <SheetTitle>Edit Resit</SheetTitle>
          <SheetDescription>Fix typo, harga atau qty lauk yang tertinggal.</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <div className="flex flex-col gap-4">
          {error && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-restaurant" className="text-sm font-medium">
              Nama Kedai
            </label>
            <Input
              id="edit-restaurant"
              value={restaurantName}
              onChange={(e) => setRestaurantName(e.target.value)}
              className="h-11"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Caj Kedai</span>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-xs text-muted-foreground">Service Charge</span>
              {[0, 1000].map((bps) => (
                <button
                  key={bps}
                  type="button"
                  aria-pressed={serviceChargeBps === bps}
                  onClick={() => setServiceChargeBps(bps)}
                  className={cn(
                    "h-9 flex-1 rounded-lg border font-mono text-sm tabular-nums transition-colors",
                    serviceChargeBps === bps
                      ? "border-primary bg-primary/10 font-semibold text-primary"
                      : "border-border text-muted-foreground hover:bg-muted",
                  )}
                >
                  {bps / 100}%
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-xs text-muted-foreground">SST</span>
              {[0, 600, 800].map((bps) => (
                <button
                  key={bps}
                  type="button"
                  aria-pressed={sstBps === bps}
                  onClick={() => setSstBps(bps)}
                  className={cn(
                    "h-9 flex-1 rounded-lg border font-mono text-sm tabular-nums transition-colors",
                    sstBps === bps
                      ? "border-primary bg-primary/10 font-semibold text-primary"
                      : "border-border text-muted-foreground hover:bg-muted",
                  )}
                >
                  {bps / 100}%
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-xs text-muted-foreground">Rounding</span>
              {[
                { label: "RM 0.00", sen: 0 },
                { label: "Auto 5-sen", sen: computeBnmRoundingSen(itemsSubtotalSen + scSen + sstSen) },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={roundingSen === opt.sen}
                  onClick={() => setRoundingSen(opt.sen)}
                  className={cn(
                    "h-9 flex-1 rounded-lg border text-xs font-medium tabular-nums transition-colors",
                    roundingSen === opt.sen
                      ? "border-primary bg-primary/10 font-semibold text-primary"
                      : "border-border text-muted-foreground hover:bg-muted",
                  )}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                aria-label="Kurangkan rounding 1 sen"
                onClick={() => setRoundingSen(Math.max(-5, roundingSen - 1))}
                className="h-9 w-9 rounded-lg border text-sm font-semibold text-muted-foreground hover:bg-muted"
              >
                −1
              </button>
              <button
                type="button"
                aria-label="Tambah rounding 1 sen"
                onClick={() => setRoundingSen(Math.min(5, roundingSen + 1))}
                className="h-9 w-9 rounded-lg border text-sm font-semibold text-muted-foreground hover:bg-muted"
              >
                +1
              </button>
              <span className="w-14 shrink-0 text-right font-mono text-sm tabular-nums">
                {roundingSen > 0 ? "+" : ""}
                {roundingSen !== 0 ? formatRM(roundingSen).replace("RM ", "") : "0.00"}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Lauk & Air</span>
            {draftItems.map((it, idx) => {
              const invalid = rowIsInvalid(it);
              return (
              <div
                key={idx}
                className={cn(
                  "flex flex-col gap-1.5 rounded-lg border border-dashed p-2.5",
                  invalid && "border-destructive",
                )}
              >
                <div className="flex items-center gap-2">
                  <Input
                    aria-label={`Nama item ${idx + 1}`}
                    value={it.name}
                    onChange={(e) => updateDraft(idx, { name: e.target.value })}
                    className={cn("h-11 flex-1", invalid && !it.name.trim() && "border-destructive")}
                  />
                  <button
                    type="button"
                    aria-label={`Buang item ${idx + 1}`}
                    onClick={() => {
                      if (claimerNamesFor(it.id).length > 0) {
                        setConfirmDeleteIdx((prev) => (prev === idx ? null : idx));
                      } else {
                        setDraftItems((prev) => prev.filter((_, i) => i !== idx));
                      }
                    }}
                    disabled={draftItems.length === 1}
                    className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-40"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                {confirmDeleteIdx === idx && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-alert/10 px-3 py-2 text-xs text-alert">
                    <span>
                      Item ini sudah dituntut oleh {claimerNamesFor(it.id).join(", ")}. Pasti nak buang?
                    </span>
                    <span className="flex gap-1.5">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="h-9"
                        onClick={() => {
                          setConfirmDeleteIdx(null);
                          setDraftItems((prev) => prev.filter((_, i) => i !== idx));
                        }}
                      >
                        Ya, Buang
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9"
                        onClick={() => setConfirmDeleteIdx(null)}
                      >
                        Batal
                      </Button>
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <div className="flex items-center rounded-lg border">
                    <button
                      type="button"
                      aria-label={`Kurangkan qty item ${idx + 1}`}
                      onClick={() => updateDraft(idx, { qty: Math.max(1, it.qty - 1) })}
                      className="h-11 w-11 hover:bg-muted"
                    >
                      −
                    </button>
                    <span className="w-8 text-center font-mono text-sm tabular-nums">{it.qty}</span>
                    <button
                      type="button"
                      aria-label={`Tambah qty item ${idx + 1}`}
                      onClick={() => updateDraft(idx, { qty: Math.min(99, it.qty + 1) })}
                      className="h-11 w-11 hover:bg-muted"
                    >
                      +
                    </button>
                  </div>
                  <div className="relative flex-1">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-sm text-muted-foreground">
                      RM
                    </span>
                    <Input
                      inputMode="decimal"
                      aria-label={`Harga jumlah item ${idx + 1}`}
                      value={it.rm}
                      onChange={(e) => updateDraft(idx, { rm: e.target.value })}
                      className={cn(
                        "h-11 pl-11 text-right font-mono tabular-nums",
                        invalid && parsePositiveSen(it.rm) <= 0 && it.rm.trim() !== "" && "border-destructive",
                        isPriceOverCap(it.rm) && "border-destructive",
                      )}
                    />
                  </div>
                  <button
                    type="button"
                    aria-pressed={it.isShared}
                    onClick={() => updateDraft(idx, { isShared: !it.isShared })}
                    className={cn(
                      "h-11 shrink-0 rounded-lg border px-3 text-xs font-semibold transition-colors",
                      it.isShared
                        ? "border-alert/40 bg-alert/10 text-alert"
                        : "border-border text-muted-foreground hover:bg-muted",
                    )}
                  >
                    Kongsi
                  </button>
                </div>
                {isPriceOverCap(it.rm) && (
                  <p role="alert" className="text-xs text-destructive">
                    Maksimum RM 9,999.99 sebaris — semak kalau tersalah taip.
                  </p>
                )}
              </div>
              );
            })}
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() =>
                setDraftItems((prev) => [...prev, { name: "", qty: 1, rm: "", isShared: false }])
              }
            >
              <Plus /> Tambah Lauk / Air
            </Button>
          </div>

          <Button className="h-12 text-base font-semibold" disabled={saving} onClick={() => void save()}>
            <Check /> {saving ? "Menyimpan…" : "Simpan Edit"}
          </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
