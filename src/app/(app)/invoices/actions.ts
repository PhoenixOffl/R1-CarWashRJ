"use server";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { loyaltyVisits } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { BillError, cancelBill, editInput, updateBill, type EditInput } from "@/lib/billing/createBill";

type Res = { ok: true; message: string } | { ok: false; error: string };

// Admin only. Checked here on the server, not just by hiding buttons.
export async function editInvoice(number: string, raw: EditInput): Promise<Res> {
  const s = await requireSession("admin");
  const parsed = editInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid invoice" };
  try {
    const r = await updateBill(db, number, parsed.data, s.userId);
    revalidatePath("/invoices"); revalidatePath(`/invoices/${number}`);
    const note = r.treatment === "free_reward" ? " Still a free reward wash." : r.treatment === "prepaid_credit" ? " Still uses one prepaid credit." : "";
    return { ok: true, message: `Saved.${note}` };
  } catch (e) {
    if (e instanceof BillError) return { ok: false, error: e.message };
    console.error(e); return { ok: false, error: "Could not save the changes." };
  }
}

export async function cancelInvoice(number: string): Promise<Res> {
  const s = await requireSession("admin");
  try {
    if (number.toUpperCase().startsWith("HIST-")) {
      const [standalone] = await db.select().from(invoices).where(eq(invoices.invoiceNumber, number)).limit(1);
      if (standalone) {
        if (standalone.paymentStatus === "CANCELLED") throw new BillError("This invoice is already cancelled.", 409);
        await db.transaction(async (tx) => {
          await tx.update(invoices).set({ paymentStatus: "CANCELLED" }).where(eq(invoices.invoiceNumber, number));
          await tx.insert((await import("@/db/schema")).invoiceAudit).values({
            invoiceNumber: number, action: "cancel", userId: s.userId,
            details: { historical: true, service: standalone.service, total: standalone.grandTotal, status: standalone.paymentStatus },
          });
        });
        revalidatePath("/invoices"); revalidatePath(`/invoices/${number}`);
        return { ok: true, message: `${number} cancelled. Historical billing record preserved; loyalty was not affected.` };
      }
      const [visit] = await db.select().from(loyaltyVisits).where(and(
        eq(loyaltyVisits.historicalReference, number),
        eq(loyaltyVisits.visitType, "historical_paid"),
      )).limit(1);
      if (!visit) throw new BillError("Historical invoice not found", 404);
      if (visit.isCancelled) throw new BillError("This invoice is already cancelled.", 409);
      // Keep the historical record and its original details; only mark it cancelled.
      // Historical visits never change loyalty credits or balances.
      await db.update(loyaltyVisits).set({ isCancelled: true }).where(eq(loyaltyVisits.id, visit.id));
      revalidatePath("/loyalty/invoices");
      revalidatePath("/invoices");
      revalidatePath(`/invoices/${number}`);
      return { ok: true, message: `${number} cancelled. Historical details were preserved; no loyalty balance was changed.` };
    }
    await cancelBill(db, number, s.userId);
    revalidatePath("/invoices"); revalidatePath(`/invoices/${number}`);
    return { ok: true, message: `${number} cancelled. Any loyalty effect was reversed.` };
  } catch (e) {
    if (e instanceof BillError) return { ok: false, error: e.message };
    console.error(e); return { ok: false, error: "Could not cancel the invoice." };
  }
}
