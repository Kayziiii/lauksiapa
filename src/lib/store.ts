import { promises as fs } from "node:fs";
import path from "node:path";
import type { Bill, BillClaim, BillItem, BillParticipant } from "./types";

export interface BillSnapshot {
  bill: Bill;
  items: BillItem[];
  participants: BillParticipant[];
  claims: BillClaim[];
}

export interface NewBillInput {
  bill: Bill;
  items: (Omit<BillItem, "id" | "billId" | "sortOrder"> & { sortOrder?: number })[];
  participant?: Pick<BillParticipant, "name">;
}

export interface BillStore {
  createBill(input: NewBillInput): Promise<Bill>;
  seedBill(snapshot: BillSnapshot): Promise<Bill>;
  getBill(billId: string): Promise<BillSnapshot | null>;
  updateBill(billId: string, patch: Partial<Bill>): Promise<Bill | null>;
  upsertParticipant(billId: string, name: string): Promise<BillParticipant | null>;
  togglePaid(billId: string, participantId: string): Promise<BillParticipant | null>;
  upsertClaim(billId: string, itemId: string, participantId: string, qtyClaimed: number): Promise<void>;
  updateItems(billId: string, items: BillItem[]): Promise<void>;
}

interface DbShape {
  bills: Record<string, Bill>;
  items: Record<string, BillItem[]>;
  participants: Record<string, BillParticipant[]>;
  claims: Record<string, BillClaim[]>;
}

const EMPTY_DB: DbShape = { bills: {}, items: {}, participants: {}, claims: {} };

// Local JSON fallback so Day 1-2 testing works before Supabase is wired (Task 03).
// shortcut: single-process file locking, fine for local dev only; swap for Supabase in prod.
export class LocalJsonBillStore implements BillStore {
  constructor(private readonly filePath = path.join(process.cwd(), ".data", "bills.json")) {}

  private async read(): Promise<DbShape> {
    try {
      return { ...EMPTY_DB, ...(JSON.parse(await fs.readFile(this.filePath, "utf8")) as DbShape) };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return { ...EMPTY_DB };
      throw e;
    }
  }

  private async write(db: DbShape): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(db, null, 2), "utf8");
  }

  private id(len = 10): string {
    // crypto.randomUUID is available in Node 19+ and Edge; used for portability.
    return crypto.randomUUID().replace(/-/g, "").slice(0, len);
  }

  async createBill(input: NewBillInput): Promise<Bill> {
    const db = await this.read();
    const billId = this.id();
    const bill: Bill = { ...input.bill, id: billId, createdAt: new Date().toISOString() };
    db.bills[billId] = bill;
    db.items[billId] = input.items.map((item, i) => ({
      ...item,
      id: this.id(8),
      billId,
      sortOrder: item.sortOrder ?? i,
    }));
    db.participants[billId] = [];
    db.claims[billId] = [];
    if (input.participant) {
      db.participants[billId].push({
        id: this.id(8),
        billId,
        name: input.participant.name,
        isPaid: false,
        createdAt: new Date().toISOString(),
      });
    }
    await this.write(db);
    return bill;
  }

  async seedBill(snapshot: BillSnapshot): Promise<Bill> {
    const db = await this.read();
    const billId = this.id();
    const bill: Bill = { ...snapshot.bill, id: billId };
    db.bills[billId] = bill;
    db.items[billId] = snapshot.items.map((item) => ({ ...item, billId }));
    db.participants[billId] = snapshot.participants.map((p) => ({ ...p, billId }));
    db.claims[billId] = snapshot.claims.map((c) => ({ ...c, billId }));
    await this.write(db);
    return bill;
  }

  async getBill(billId: string): Promise<BillSnapshot | null> {
    const db = await this.read();
    const bill = db.bills[billId];
    if (!bill) return null;
    return {
      bill,
      items: [...(db.items[billId] ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
      participants: db.participants[billId] ?? [],
      claims: db.claims[billId] ?? [],
    };
  }

  async updateBill(billId: string, patch: Partial<Bill>): Promise<Bill | null> {
    const db = await this.read();
    const bill = db.bills[billId];
    if (!bill) return null;
    db.bills[billId] = { ...bill, ...patch, id: billId };
    await this.write(db);
    return db.bills[billId];
  }

  async upsertParticipant(billId: string, name: string): Promise<BillParticipant | null> {
    const db = await this.read();
    if (!db.bills[billId]) return null;
    const trimmed = name.trim();
    if (!trimmed) throw new Error("Nama kosong la");
    const existing = (db.participants[billId] ?? []).find(
      (p) => p.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (existing) return existing;
    const participant: BillParticipant = {
      id: this.id(8),
      billId,
      name: trimmed,
      isPaid: false,
      createdAt: new Date().toISOString(),
    };
    db.participants[billId] = [...(db.participants[billId] ?? []), participant];
    await this.write(db);
    return participant;
  }

  async togglePaid(billId: string, participantId: string): Promise<BillParticipant | null> {
    const db = await this.read();
    if (!db.bills[billId]) return null;
    const list = db.participants[billId] ?? [];
    const idx = list.findIndex((p) => p.id === participantId);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], isPaid: !list[idx].isPaid };
    await this.write(db);
    return list[idx];
  }

  async upsertClaim(
    billId: string,
    itemId: string,
    participantId: string,
    qtyClaimed: number,
  ): Promise<void> {
    const db = await this.read();
    if (!db.bills[billId]) return;
    const list = db.claims[billId] ?? [];
    const idx = list.findIndex(
      (c) => c.itemId === itemId && c.participantId === participantId,
    );
    if (qtyClaimed <= 0) {
      if (idx !== -1) list.splice(idx, 1);
    } else if (idx !== -1) {
      list[idx] = { ...list[idx], qtyClaimed };
    } else {
      list.push({ id: this.id(8), billId, itemId, participantId, qtyClaimed });
    }
    db.claims[billId] = list;
    await this.write(db);
  }

  async updateItems(billId: string, items: BillItem[]): Promise<void> {
    const db = await this.read();
    if (!db.bills[billId]) return;
    db.items[billId] = items.map((item, i) => ({ ...item, billId, sortOrder: item.sortOrder ?? i }));
    // Remove claims that point at items that no longer exist.
    const itemIds = new Set(items.map((i) => i.id));
    db.claims[billId] = (db.claims[billId] ?? []).filter((c) => itemIds.has(c.itemId));
    await this.write(db);
  }
}

export function getBillStore(): BillStore {
  // Supabase store arrives in Task 03; until env vars exist, JSON file is enough.
  return new LocalJsonBillStore();
}
