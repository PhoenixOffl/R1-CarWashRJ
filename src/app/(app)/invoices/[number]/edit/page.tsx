import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db/client";
import { invoiceItems, invoicePayments, invoices } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import EditForm from "./EditForm";

export const dynamic = "force-dynamic";

export default async function EditPage({ params }: { params: Promise<{ number: string }> }) {
  await requireSession("admin");
  const { number } = await params;
  const [inv] = await db.select({
    customerName: invoices.customerName,
    paymentMethod: invoices.paymentMethod,
    paymentReceived: invoices.paymentReceived,
    paymentStatus: invoices.paymentStatus,
    discount: invoices.discount,
  }).from(invoices).where(eq(invoices.invoiceNumber, number)).limit(1);
  if (!inv) notFound();
  if (inv.paymentStatus === "CANCELLED") redirect(`/invoices/${number}`);
  const [items, payments] = await Promise.all([
    db.select().from(invoiceItems).where(eq(invoiceItems.invoiceNumber, number)),
    db.select({ method: invoicePayments.method, amount: invoicePayments.amount })
      .from(invoicePayments).where(eq(invoicePayments.invoiceNumber, number)),
  ]);
  const loyalty = inv.paymentMethod === "PREPAID" || inv.paymentMethod === "LOYALTY REWARD";
  return <EditForm number={number} name={inv.customerName} method={inv.paymentMethod} received={inv.paymentReceived}
    discount={inv.discount} payments={payments} items={items.map((i) => ({ name: i.serviceName, price: String(i.price) }))} loyalty={loyalty} />;
}
