"use server";
import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { customers, loyaltyCards } from "@/db/schema";
import { loadCards } from "@/lib/loyalty/queries";
import { requireSession } from "@/lib/auth/session";
import { BillError } from "@/lib/billing/createBill";
import { cancelHistorical, editHistorical, registerCard, registerInput, type RegisterInput } from "@/lib/loyalty/register";

type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (e: unknown): { ok: false; error: string } => {
  if (e instanceof BillError) return { ok: false, error: e.message };
  console.error(e); return { ok: false, error: "Something went wrong. Please try again." };
};

// Staff and admin can look up an existing customer by mobile number.
export async function lookupCustomerAction(phone: string): Promise<
  | { ok: true; found: false }
  | { ok: true; found: true; customerName: string; vehicleNumber: string; vehicleCategory: string }
  | { ok: false; error: string }
> {
  await requireSession();
  if (!/^\d{10}$/.test(phone)) return { ok: false, error: "Enter a valid 10-digit mobile number." };
  try {
    const [customer] = await db.select().from(customers).where(eq(customers.customerPhone, phone)).limit(1);
    const cards = await db.select().from(loyaltyCards)
      .where(eq(loyaltyCards.customerPhone, phone))
      .orderBy(desc(loyaltyCards.createdAt));
    if (!customer && cards.length === 0) return { ok: true, found: false };
    const views = await loadCards(db, [phone]);
    const active = views.find((card) => card.effective === "active");
    const selected = (active && cards.find((card) => card.cardNumber === active.cardNumber)) ?? cards[0];
    return {
      ok: true,
      found: true,
      customerName: customer?.customerName ?? selected?.customerName ?? "",
      vehicleNumber: selected?.vehicleNumber ?? "",
      vehicleCategory: selected?.vehicleCategory ?? "",
    };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Customer lookup is temporarily unavailable." };
  }
}

// Staff and admin can register cards.
export async function registerCardAction(raw: RegisterInput): Promise<Res<{ cardNumber: string }>> {
  await requireSession();
  const p = registerInput.safeParse(raw);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Invalid card details" };
  try { const r = await registerCard(db, p.data); revalidatePath("/loyalty/customer"); return { ok: true, cardNumber: r.cardNumber }; }
  catch (e) { return fail(e); }
}

// Admin only.
export async function cancelHistoricalAction(ref: string, cardNumber: string): Promise<Res> {
  await requireSession("admin");
  try { await cancelHistorical(db, ref); revalidatePath(`/loyalty/customer/${cardNumber}`); return { ok: true }; } catch (e) { return fail(e); }
}
export async function editHistoricalAction(ref: string, cardNumber: string, service: string, amount: number): Promise<Res> {
  await requireSession("admin");
  try { await editHistorical(db, ref, service, amount); revalidatePath(`/loyalty/customer/${cardNumber}`); return { ok: true }; } catch (e) { return fail(e); }
}
