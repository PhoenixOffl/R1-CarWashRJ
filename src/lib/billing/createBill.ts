import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import {
  customerVehicles, customers, invoiceAudit, invoiceItems, invoicePayments, invoices, loyaltyCards, loyaltyPackages, loyaltyRedemptions, loyaltyVisits,
} from "@/db/schema";
import { decideBilling, normalizePlate, type LoyaltyCard } from "@/lib/loyalty/rules";
import { isoToday, loadCards, showsIndicator } from "@/lib/loyalty/queries";
import { lookupPrice } from "@/lib/pricing/priceList";
import { CATEGORIES } from "./categories";
export { CATEGORIES };

export const billInput = z.object({
  customerName: z.string().trim().optional().default(""),
  customerPhone: z.string().trim().regex(/^\d{10}$/, "Enter a valid 10-digit mobile number").optional().or(z.literal("")),
  vehicleNumber: z.string().trim().optional().default(""),
  vehicleName: z.string().trim().max(100).optional(),
  vehicleCategory: z.enum(CATEGORIES),
  items: z.array(z.object({
    name: z.string().trim().min(1),
    price: z.number().nonnegative().nullable().optional(), // blank = price list
  })).min(1, "Add at least one service"),
  discount: z.number().nonnegative().default(0),
  paymentReceived: z.number().nonnegative().default(0),
  paymentMethod: z.string().trim().min(1, "Payment method is required"),
  payments: z.array(z.object({ method: z.enum(["CASH", "UPI", "CARD"]), amount: z.number().positive() })).max(3).optional(),
  billToken: z.string().trim().min(8).optional(),
});
export type BillInput = z.infer<typeof billInput>;

export class BillError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface BillResult {
  invoiceNumber: string;
  treatment: "normal" | "paid_progress" | "paid_no_progress" | "prepaid_credit" | "free_reward";
  cardNumber?: string;
  paymentStatus: string;
}

/** Undo whatever this invoice did to a loyalty card. Throws BillError if that would corrupt the card. */
async function reverseLoyalty(tx: Tx, invoiceNumber: string, today: string): Promise<void> {
  const [v] = await tx.select().from(loyaltyVisits).where(eq(loyaltyVisits.invoiceNumber, invoiceNumber));
  const [r] = await tx.select().from(loyaltyRedemptions).where(eq(loyaltyRedemptions.invoiceNumber, invoiceNumber));
  const cardId = v?.loyaltyCardId ?? r?.loyaltyCardId;
  if (!cardId) return;
  const [card] = await tx.select().from(loyaltyCards).where(eq(loyaltyCards.id, cardId)).for("update");
  const type = v?.visitType ?? r!.redemptionType;

  if (type === "free_reward") {
    const clash = (await loadCards(tx, [card.customerPhone], today)).filter((c) => c.id !== card.id
      && c.vehicleCategory === card.vehicleCategory && normalizePlate(c.vehicleNumber) === normalizePlate(card.vehicleNumber) && showsIndicator(c));
    if (clash.length) throw new BillError("A newer active card exists for this vehicle, so the free wash cannot be reversed.", 409);
    await tx.delete(loyaltyRedemptions).where(eq(loyaltyRedemptions.invoiceNumber, invoiceNumber));
    await tx.delete(loyaltyVisits).where(eq(loyaltyVisits.invoiceNumber, invoiceNumber));
    await tx.update(loyaltyCards).set({ previousPaidVisits: 5, status: "active" }).where(eq(loyaltyCards.id, card.id));
    return;
  }
  const [rewarded] = await tx.select({ id: loyaltyRedemptions.id }).from(loyaltyRedemptions)
    .where(and(eq(loyaltyRedemptions.loyaltyCardId, card.id), eq(loyaltyRedemptions.redemptionType, "free_reward"), ne(loyaltyRedemptions.invoiceNumber, invoiceNumber))).limit(1);
  if (rewarded) throw new BillError("The free wash on this card was already given. Cancel or edit the free wash first, then this one.", 409);
  await tx.delete(loyaltyRedemptions).where(eq(loyaltyRedemptions.invoiceNumber, invoiceNumber));
  await tx.delete(loyaltyVisits).where(eq(loyaltyVisits.invoiceNumber, invoiceNumber));
  await tx.update(loyaltyCards).set({
    previousPaidVisits: sql`GREATEST(${loyaltyCards.previousPaidVisits} - 1, 0)`,
    ...(type === "prepaid" ? { prepaidCreditsRemaining: sql`LEAST(${loyaltyCards.prepaidCreditsRemaining} + 1, 5)` } : {}),
  }).where(eq(loyaltyCards.id, card.id));
  if (type === "prepaid") {
    await tx.update(loyaltyPackages).set({ creditsRemaining: sql`LEAST(${loyaltyPackages.creditsRemaining} + 1, ${loyaltyPackages.washesPurchased})` })
      .where(eq(loyaltyPackages.loyaltyCardId, card.id));
  }
}

/** Price, decide the loyalty treatment, write the invoice and the loyalty records. */
async function saveBill(tx: Tx, input: BillInput, userId: number | null, today: string,
  existing?: { invoiceNumber: string; invoiceDate: string; vehicleName?: string }): Promise<BillResult> {
  const phone = input.customerPhone || null;
  const plate = normalizePlate(input.vehicleNumber);
  const recordDate = existing?.invoiceDate ?? today;
  const vehicleName = input.vehicleName ?? existing?.vehicleName ?? "";

  // Resolve a permanent profile by phone first, then by vehicle for walk-in customers.
  let profile: typeof customers.$inferSelect | undefined;
  if (phone) {
    [profile] = await tx.select().from(customers).where(eq(customers.customerPhone, phone)).limit(1);
  }
  if (!profile && plate) {
    const [match] = await tx.select({ customer: customers }).from(customerVehicles)
      .innerJoin(customers, eq(customers.id, customerVehicles.customerId))
      .where(eq(customerVehicles.vehicleNumber, plate)).limit(1);
    profile = match?.customer;
  }
  if (!profile) {
    const [created] = await tx.insert(customers).values({
      customerPhone: phone,
      customerName: input.customerName || "Walk-in Customer",
    }).returning();
    profile = created;
  } else if (phone && !profile.customerPhone) {
    const [phoneOwner] = await tx.select().from(customers).where(eq(customers.customerPhone, phone)).limit(1);
    if (phoneOwner && phoneOwner.id !== profile.id) profile = phoneOwner;
    else {
      await tx.update(customers).set({
        customerPhone: phone,
        ...(input.customerName ? { customerName: input.customerName } : {}),
      }).where(eq(customers.id, profile.id));
      profile = { ...profile, customerPhone: phone, ...(input.customerName ? { customerName: input.customerName } : {}) };
    }
  } else if (input.customerName && input.customerName !== "Walk-in Customer") {
    await tx.update(customers).set({ customerName: input.customerName }).where(eq(customers.id, profile.id));
    profile = { ...profile, customerName: input.customerName };
  }

  let vehicleId: number | undefined;
  if (plate) {
    const [existingVehicle] = await tx.select().from(customerVehicles)
      .where(and(eq(customerVehicles.customerId, profile.id), eq(customerVehicles.vehicleNumber, plate))).limit(1);
    vehicleId = existingVehicle?.id;
    if (!vehicleId) {
      const [createdVehicle] = await tx.insert(customerVehicles).values({
        customerId: profile.id, vehicleNumber: plate, vehicleCategory: input.vehicleCategory, vehicleName,
      }).returning();
      vehicleId = createdVehicle.id;
    } else if (existingVehicle.vehicleCategory !== input.vehicleCategory || existingVehicle.vehicleName !== vehicleName) {
      await tx.update(customerVehicles).set({ vehicleCategory: input.vehicleCategory, vehicleName }).where(eq(customerVehicles.id, vehicleId));
    }
  }

  const lines: { name: string; price: number }[] = [];
  for (const it of input.items) {
    let price = it.price ?? null;
    if (price === null) {
      price = (await lookupPrice(tx, input.vehicleCategory, it.name)) ?? 0;
    }
    lines.push({ name: it.name, price });
  }
  const subtotal = round2(lines.reduce((s, l) => s + l.price, 0));
  const discount = Math.min(input.discount, subtotal);
  let total = round2(subtotal - discount);
  const allocations = input.payments?.length ? input.payments : [];
  if (allocations.length && new Set(allocations.map((p) => p.method)).size !== allocations.length)
    throw new BillError("Each payment method can be added only once.");
  const allocationTotal = round2(allocations.reduce((sum, p) => sum + p.amount, 0));
  if (allocations.length && allocationTotal > total)
    throw new BillError("Payment amounts cannot exceed the invoice total.");
  let received = Math.min(allocations.length ? allocationTotal : input.paymentReceived, total);

  let decision: ReturnType<typeof decideBilling> = { kind: "normal" };
  let card: typeof loyaltyCards.$inferSelect | undefined;
  if (phone && plate) {
    const rows = await tx.select().from(loyaltyCards)
      .where(and(eq(loyaltyCards.customerPhone, phone), eq(loyaltyCards.vehicleCategory, input.vehicleCategory))).for("update");
    const mine = rows.filter((r) => normalizePlate(r.vehicleNumber) === plate);
    const done = new Set((await tx.select({ id: loyaltyRedemptions.loyaltyCardId }).from(loyaltyRedemptions)
      .where(eq(loyaltyRedemptions.redemptionType, "free_reward"))).map((r) => r.id));
    const asRules: LoyaltyCard[] = mine.map((r) => ({
      id: r.id, plan: r.planType as LoyaltyCard["plan"], status: r.status === "cancelled" ? "inactive" : (r.status as LoyaltyCard["status"]),
      startDate: r.startDate, expiryDate: r.expiryDate, paidVisits: r.previousPaidVisits,
      creditsRemaining: r.prepaidCreditsRemaining, rewardTaken: done.has(r.id),
    }));
    decision = decideBilling(asRules, { total, received }, recordDate);
    if ("cardId" in decision) { const id = decision.cardId; card = mine.find((r) => r.id === id); }
  }

  let method = allocations.length ? allocations.map((p) => p.method).join(' + ') : input.paymentMethod;
  let credit = 0;
  if (decision.kind === "free_reward") { total = 0; received = 0; method = "LOYALTY REWARD"; }
  if (decision.kind === "prepaid_credit") { credit = total; received = 0; method = "PREPAID"; }
  const settled = decision.kind === "prepaid_credit" || decision.kind === "free_reward";
  const balance = settled ? 0 : round2(total - received);
  const status = settled || balance === 0 ? "PAID" : received > 0 ? "PARTIALLY PAID" : "UNPAID";
  const serviceText = decision.kind === "free_reward" ? "Free Reward Wash" : lines.map((l) => l.name).join(", ");
  const free = decision.kind === "free_reward";

  let invoiceNumber: string;
  const values = {
    customerName: profile.customerName || "Walk-in Customer", customerPhone: profile.customerPhone, customerId: profile.id, vehicleId, vehicleNumber: input.vehicleNumber.toUpperCase(),
    vehicleCategory: input.vehicleCategory, vehicleName: input.vehicleName, service: serviceText, price: free ? 0 : subtotal, discount: free ? 0 : discount,
    grandTotal: total, paymentReceived: received, balanceDue: balance, paymentMethod: method, paymentStatus: status, loyaltyCredit: credit,
  };
  if (existing) {
    invoiceNumber = existing.invoiceNumber;
    await tx.update(invoices).set(values).where(eq(invoices.invoiceNumber, invoiceNumber));
    await tx.delete(invoiceItems).where(eq(invoiceItems.invoiceNumber, invoiceNumber));
    await tx.delete(invoicePayments).where(eq(invoicePayments.invoiceNumber, invoiceNumber));
  } else {
    const seq = await tx.execute(sql`SELECT nextval('r1_invoice_number_seq') AS n`);
    invoiceNumber = `R1-${String(Number((seq as unknown as { n: string }[])[0].n)).padStart(6, "0")}`;
    await tx.insert(invoices).values({ ...values, invoiceNumber, invoiceDate: today, billToken: input.billToken ?? null, createdBy: userId });
  }
  if (allocations.length && !settled) await tx.insert(invoicePayments).values(allocations.map((p) => ({ invoiceNumber, method: p.method, amount: p.amount })));
  await tx.insert(invoiceItems).values(free ? [{ invoiceNumber, serviceName: serviceText, price: 0, quantity: 1 }]
    : lines.map((l) => ({ invoiceNumber, serviceName: l.name, price: l.price, quantity: 1 })));
  if (card) {
    const visit = (type: string) => tx.insert(loyaltyVisits).values({ loyaltyCardId: card!.id, invoiceNumber, visitDate: recordDate,
      visitType: type, serviceName: serviceText, vehicleCategory: input.vehicleCategory });
    const redeem = (type: string) => tx.insert(loyaltyRedemptions).values({ loyaltyCardId: card!.id, invoiceNumber, redemptionType: type,
      redemptionDate: recordDate, vehicleNumber: card!.vehicleNumber, serviceName: serviceText });
    if (decision.kind === "paid_progress") {
      await visit("paid");
      await tx.update(loyaltyCards).set({ previousPaidVisits: sql`${loyaltyCards.previousPaidVisits} + 1` }).where(eq(loyaltyCards.id, card.id));
    } else if (decision.kind === "prepaid_credit") {
      await visit("prepaid"); await redeem("prepaid");
      await tx.update(loyaltyCards).set({ prepaidCreditsRemaining: sql`GREATEST(${loyaltyCards.prepaidCreditsRemaining} - 1, 0)`,
        previousPaidVisits: sql`${loyaltyCards.previousPaidVisits} + 1` }).where(eq(loyaltyCards.id, card.id));
      await tx.update(loyaltyPackages).set({ creditsRemaining: sql`GREATEST(${loyaltyPackages.creditsRemaining} - 1, 0)` })
        .where(eq(loyaltyPackages.loyaltyCardId, card.id));
    } else if (decision.kind === "free_reward") {
      await visit("free_reward"); await redeem("free_reward");
      await tx.update(loyaltyCards).set({ previousPaidVisits: 0, status: "completed" }).where(eq(loyaltyCards.id, card.id));
    }
  }
  return { invoiceNumber, treatment: decision.kind, cardNumber: card?.cardNumber, paymentStatus: status };
}

function mapDuplicate(e: unknown): never {
  const err = e as { code?: string; constraint_name?: string; cause?: { code?: string; constraint_name?: string } };
  const c = err.cause ?? err;
  if (c.code === "23505" && c.constraint_name === "idx_invoices_bill_token")
    throw new BillError("This bill was already submitted. Reload the page to start a new one.", 409);
  throw e;
}

export async function createBill(db: Db, raw: BillInput, userId: number | null, today = isoToday()): Promise<BillResult> {
  const input = billInput.parse(raw);
  try {
    return await db.transaction(async (tx) => {
      const res = await saveBill(tx, input, userId, today);
      await tx.insert(invoiceAudit).values({ invoiceNumber: res.invoiceNumber, action: "create", userId, details: { treatment: res.treatment } });
      return res;
    });
  } catch (e) { return mapDuplicate(e); }
}

/** Editable fields only. Phone, vehicle and category stay fixed so the loyalty link cannot be broken by a typo. */
export const editInput = billInput.pick({ customerName: true, items: true, discount: true, paymentReceived: true, paymentMethod: true, payments: true });
export type EditInput = z.infer<typeof editInput>;

export async function updateBill(db: Db, invoiceNumber: string, raw: EditInput, userId: number | null, today = isoToday()): Promise<BillResult> {
  const edit = editInput.parse(raw);
  return db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(eq(invoices.invoiceNumber, invoiceNumber)).for("update");
    if (!inv) throw new BillError("Invoice not found", 404);
    if (inv.paymentStatus === "CANCELLED") throw new BillError("A cancelled invoice cannot be edited.", 409);
    await reverseLoyalty(tx, invoiceNumber, today);
    const before = { service: inv.service, total: inv.grandTotal, received: inv.paymentReceived, status: inv.paymentStatus, method: inv.paymentMethod };
    const res = await saveBill(tx, { ...edit, customerPhone: inv.customerPhone ?? "", vehicleNumber: inv.vehicleNumber,
      vehicleCategory: inv.vehicleCategory as BillInput["vehicleCategory"], vehicleName: inv.vehicleName ?? "" }, userId, today, { invoiceNumber, invoiceDate: inv.invoiceDate, vehicleName: inv.vehicleName ?? "" });
    await tx.insert(invoiceAudit).values({ invoiceNumber, action: "edit", userId, details: { before, treatment: res.treatment } });
    return res;
  });
}

export async function cancelBill(db: Db, invoiceNumber: string, userId: number | null, today = isoToday()): Promise<void> {
  await db.transaction(async (tx) => {
    const [inv] = await tx.select().from(invoices).where(eq(invoices.invoiceNumber, invoiceNumber)).for("update");
    if (!inv) throw new BillError("Invoice not found", 404);
    if (inv.paymentStatus === "CANCELLED") throw new BillError("This invoice is already cancelled.", 409);
    await reverseLoyalty(tx, invoiceNumber, today);
    await tx.update(invoices).set({ paymentStatus: "CANCELLED" }).where(eq(invoices.invoiceNumber, invoiceNumber));
    await tx.insert(invoiceAudit).values({ invoiceNumber, action: "cancel", userId,
      details: { service: inv.service, total: inv.grandTotal, received: inv.paymentReceived, status: inv.paymentStatus } });
  });
}


/** Create a standalone historical invoice. This deliberately does not read or write loyalty tables. */
export const historicalBillInput = z.object({
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD for the historical wash date"),
  customerName: z.string().trim().min(1, "Customer name is required"),
  customerPhone: z.string().trim().regex(/^\d{10}$/, "Enter a valid 10-digit mobile number").optional().or(z.literal("")),
  vehicleNumber: z.string().trim().min(1, "Vehicle number is required"),
  vehicleName: z.string().trim().max(100).optional().default(""),
  vehicleCategory: z.enum(CATEGORIES),
  items: z.array(z.object({
    name: z.string().trim().min(1),
    price: z.number().nonnegative().nullable().optional(),
  })).min(1, "Add at least one service"),
  discount: z.number().nonnegative().default(0),
  paymentMethod: z.enum(["CASH", "UPI", "CARD"]),
});
export type HistoricalBillInput = z.infer<typeof historicalBillInput>;

export async function createHistoricalBill(db: Db, raw: HistoricalBillInput, userId: number | null): Promise<BillResult> {
  const input = historicalBillInput.parse(raw);
  const today = isoToday();
  if (input.invoiceDate > today) throw new BillError("Historical wash date cannot be in the future.");
  const plate = input.vehicleNumber.trim().toUpperCase();
  const lines: { name: string; price: number }[] = [];
  for (const item of input.items) {
    const price = item.price ?? (await lookupPrice(db, input.vehicleCategory, item.name)) ?? 0;
    lines.push({ name: item.name, price: round2(price) });
  }
  const subtotal = round2(lines.reduce((sum, line) => sum + line.price, 0));
  const discount = Math.min(input.discount, subtotal);
  const total = round2(subtotal - discount);

  return db.transaction(async (tx) => {
    // Link the standalone historical invoice to the same permanent customer/vehicle
    // profile used by regular billing. This does not access loyalty records.
    const phone = input.customerPhone || null;
    let profile: typeof customers.$inferSelect | undefined;
    if (phone) {
      [profile] = await tx.select().from(customers).where(eq(customers.customerPhone, phone)).limit(1);
    }
    if (!profile) {
      const [created] = await tx.insert(customers).values({
        customerPhone: phone,
        customerName: input.customerName || "Walk-in Customer",
      }).returning();
      profile = created;
    } else if (input.customerName && input.customerName !== profile.customerName) {
      await tx.update(customers).set({ customerName: input.customerName }).where(eq(customers.id, profile.id));
      profile = { ...profile, customerName: input.customerName };
    }

    let vehicleId: number | undefined;
    const [existingVehicle] = await tx.select().from(customerVehicles)
      .where(and(eq(customerVehicles.customerId, profile.id), eq(customerVehicles.vehicleNumber, plate))).limit(1);
    if (existingVehicle) {
      vehicleId = existingVehicle.id;
      if (existingVehicle.vehicleCategory !== input.vehicleCategory || existingVehicle.vehicleName !== input.vehicleName) {
        await tx.update(customerVehicles).set({
          vehicleCategory: input.vehicleCategory, vehicleName: input.vehicleName,
        }).where(eq(customerVehicles.id, existingVehicle.id));
      }
    } else {
      const [createdVehicle] = await tx.insert(customerVehicles).values({
        customerId: profile.id, vehicleNumber: plate,
        vehicleCategory: input.vehicleCategory, vehicleName: input.vehicleName,
      }).returning();
      vehicleId = createdVehicle.id;
    }

    const seq = await tx.execute(sql`SELECT nextval('r1_historical_reference_seq') AS n`);
    const n = Number((seq as unknown as { n: string }[])[0].n);
    const invoiceNumber = `HIST-${String(n).padStart(4, "0")}`;
    const service = lines.map((line) => line.name).join(", ");
    await tx.insert(invoices).values({
      invoiceNumber,
      invoiceDate: input.invoiceDate,
      customerName: profile.customerName,
      customerPhone: profile.customerPhone,
      customerId: profile.id,
      vehicleId,
      vehicleNumber: plate,
      vehicleCategory: input.vehicleCategory,
      vehicleName: input.vehicleName,
      service,
      price: subtotal,
      discount,
      grandTotal: total,
      paymentReceived: total,
      balanceDue: 0,
      paymentMethod: input.paymentMethod,
      paymentStatus: "PAID",
      loyaltyCredit: 0,
      createdBy: userId,
    });
    await tx.insert(invoiceItems).values(lines.map((line) => ({
      invoiceNumber,
      serviceName: line.name,
      price: line.price,
      quantity: 1,
    })));
    await tx.insert(invoiceAudit).values({
      invoiceNumber,
      action: "create",
      userId,
      details: { historical: true, invoiceDate: input.invoiceDate },
    });
    return { invoiceNumber, treatment: "normal", paymentStatus: "PAID" };
  });
}
