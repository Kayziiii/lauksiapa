"use client";

import { useState } from "react";
import { Check, Copy, Download, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatRM } from "@/lib/calc";
import type { Bill, BillItem, ParticipantBreakdown } from "@/lib/types";

interface PaySheetProps {
  bill: Bill;
  items: BillItem[];
  myBreakdown: ParticipantBreakdown | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaid: () => void;
}

export function PaySheet({ bill, items, myBreakdown, open, onOpenChange, onPaid }: PaySheetProps) {
  const [copiedWhat, setCopiedWhat] = useState("");

  function copy(text: string, what: string) {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedWhat(what);
        setTimeout(() => setCopiedWhat(""), 2000);
      })
      .catch(() => window.prompt(`Salin ${what}:`, text));
  }

  if (!myBreakdown) return null;
  const claimedItems = items.filter((item) => (myBreakdown.itemSen[item.id] ?? 0) > 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="mx-auto max-h-[90dvh] max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Bayar & Settle</SheetTitle>
          <SheetDescription>Teruskan bayaran ke host: {bill.hostName}</SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-3 px-4 pb-4">
          {/* Itemized mini receipt */}
          <section aria-label="Pecahan bil kau" className="flex flex-col gap-1.5 rounded-lg border border-dashed p-3 text-sm">
            <p className="text-xs font-semibold text-muted-foreground">{bill.restaurantName}</p>
            <Separator className="border-dashed" />
            {claimedItems.map((item) => (
              <div key={item.id} className="flex justify-between gap-2">
                <span className="truncate">{item.name}</span>
                <span className="shrink-0 font-mono tabular-nums">
                  {formatRM(myBreakdown.itemSen[item.id] ?? 0)}
                </span>
              </div>
            ))}
            {claimedItems.length === 0 && (
              <p className="text-sm text-muted-foreground">Kau belum tanda lauk lagi.</p>
            )}
            <Separator className="border-dashed" />
            <div className="flex justify-between text-muted-foreground">
              <span>Lauk subtotal</span>
              <span className="font-mono tabular-nums">{formatRM(myBreakdown.subtotalSen)}</span>
            </div>
            {bill.serviceChargeBps > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>Service Charge ({bill.serviceChargeBps / 100}%)</span>
                <span className="font-mono tabular-nums">
                  {formatRM(myBreakdown.serviceChargeSen)}
                </span>
              </div>
            )}
            {bill.sstBps > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>SST ({bill.sstBps / 100}%)</span>
                <span className="font-mono tabular-nums">{formatRM(myBreakdown.sstSen)}</span>
              </div>
            )}
            <Separator className="border-dashed" />
            <div className="flex justify-between text-base font-bold">
              <span>Jumlah Kau</span>
              <span className="font-mono tabular-nums">{formatRM(myBreakdown.totalSen)}</span>
            </div>
          </section>

          {/* Host QR + account */}
          {bill.duitnowQrDataUrl && (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- data URL, no optimizer needed */}
              <img src={bill.duitnowQrDataUrl} alt="DuitNow QR host" className="size-44" />
              <a
                href={bill.duitnowQrDataUrl}
                download="lauksiapa-duitnow-qr.jpg"
                className="inline-flex h-11 items-center gap-1.5 rounded-lg border px-4 text-sm font-medium hover:bg-muted"
              >
                <Download className="size-4" /> Simpan QR
              </a>
            </div>
          )}
          {bill.bankAccountNo && (
            <div className="flex flex-col gap-1.5 text-sm">
              {bill.bankName && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{bill.bankName}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-base tracking-wide tabular-nums">
                  {bill.bankAccountNo}
                </span>
                <button
                  type="button"
                  className="inline-flex h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted"
                  onClick={() => copy(bill.bankAccountNo, "no. akaun")}
                >
                  {copiedWhat === "no. akaun" ? <Check className="size-4" /> : <Copy className="size-4" />}
                  Salin No. Akaun
                </button>
              </div>
            </div>
          )}
          <Button
            variant="outline"
            className="h-11"
            onClick={() => copy((myBreakdown.totalSen / 100).toFixed(2), "jumlah")}
          >
            {copiedWhat === "jumlah" ? <Check /> : <Copy />} Salin Jumlah
          </Button>

          {/* Paid toggle + share */}
          <Button
            className="h-12 bg-settled text-base font-semibold text-white hover:bg-settled/85"
            aria-pressed={myBreakdown.isPaid}
            onClick={onPaid}
          >
            <Check /> {myBreakdown.isPaid ? "Dah Bayar ✅ (tap untuk buang)" : "Saya Dah Bayar ✅"}
          </Button>
          <Button
            variant="outline"
            className="h-11"
            onClick={() =>
              window.open(
                `https://wa.me/?text=${encodeURIComponent(
                  `Resit ${bill.restaurantName} dah split! Tanda lauk kau sini: ${window.location.href}`,
                )}`,
                "_blank",
                "noopener",
              )
            }
          >
            <Share2 /> Kongsi Link ke WhatsApp
          </Button>
          <Badge variant="secondary" className="mx-auto w-fit">
            Scan DuitNow QR & bayar exact amount
          </Badge>
        </div>
      </SheetContent>
    </Sheet>
  );
}
