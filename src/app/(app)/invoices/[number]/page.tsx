import Image from "next/image";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/db/client";
import { invoiceItems, invoicePayments, invoices, loyaltyCards, loyaltyVisits } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import InvoiceActions from "./InvoiceActions";

export const dynamic = "force-dynamic";
const rs = (n: number) => `₹${Math.round(n)}`;

type InvoiceView = {
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  customerPhone: string | null;
  vehicleNumber: string | null;
  vehicleCategory: string;
  paymentMethod: string;
  paymentReceived: number;
  paymentStatus: string;
  discount: number;
  grandTotal: number;
  balanceDue: number;
};
type InvoiceLine = { id: number; serviceName: string; price: number; quantity: number };

export default async function InvoicePage({ params }: { params: Promise<{ number: string }> }) {
  const s = await requireSession();
  const { number } = await params;

  let inv: InvoiceView;
  let items: InvoiceLine[];
  let paymentAllocations: { method: string; amount: number }[] = [];
  let historical = false;
  let historicalNotes = "";

  // HIST references belong to loyalty_visits.historical_reference, not invoices.invoice_number.
  if (number.toUpperCase().startsWith("HIST-")) {
    const [record] = await db
      .select({ visit: loyaltyVisits, card: loyaltyCards })
      .from(loyaltyVisits)
      .innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyVisits.loyaltyCardId))
      .where(and(
        eq(loyaltyVisits.historicalReference, number),
        eq(loyaltyVisits.visitType, "historical_paid"),
      ))
      .limit(1);

    if (!record) notFound();

    const { visit, card } = record;
    const amount = visit.historicalAmount;
    if (amount == null) notFound();
    historical = true;
    historicalNotes = visit.notes;
    inv = {
      invoiceNumber: visit.historicalReference ?? number,
      invoiceDate: visit.visitDate,
      customerName: card.customerName,
      customerPhone: card.customerPhone,
      vehicleNumber: card.vehicleNumber,
      vehicleCategory: visit.vehicleCategory || card.vehicleCategory,
      paymentMethod: "Historical paid",
      paymentReceived: amount,
      paymentStatus: visit.isCancelled ? "CANCELLED" : "PAID",
      discount: 0,
      grandTotal: amount,
      balanceDue: 0,
    };
    items = [{
      id: visit.id,
      serviceName: visit.serviceName || "Wash",
      price: amount,
      quantity: 1,
    }];
  } else {
    const [regularInvoice] = await db
      .select({
        invoiceNumber: invoices.invoiceNumber,
        invoiceDate: invoices.invoiceDate,
        customerName: invoices.customerName,
        customerPhone: invoices.customerPhone,
        vehicleNumber: invoices.vehicleNumber,
        vehicleCategory: invoices.vehicleCategory,
        paymentMethod: invoices.paymentMethod,
        paymentReceived: invoices.paymentReceived,
        paymentStatus: invoices.paymentStatus,
        discount: invoices.discount,
        grandTotal: invoices.grandTotal,
        balanceDue: invoices.balanceDue,
      })
      .from(invoices)
      .where(eq(invoices.invoiceNumber, number))
      .limit(1);
    if (!regularInvoice) notFound();

    const regularItems = await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceNumber, number));
    paymentAllocations = await db.select({ method: invoicePayments.method, amount: invoicePayments.amount }).from(invoicePayments).where(eq(invoicePayments.invoiceNumber, number));

    inv = regularInvoice;
    items = regularItems.map((item) => ({ ...item, quantity: 1 }));
  }

  const cancelled = inv.paymentStatus === "CANCELLED";
  const subtotal = items.reduce((total, item) => total + item.price, 0);
  const statusClass = inv.paymentStatus === "PAID" ? "paid"
    : inv.paymentStatus === "UNPAID" ? "unpaid"
    : cancelled ? "cancelled" : "partial";

  return (
    <>
      <article className="inv">
        <div className="inv-header">
          <div className="inv-brand">
            <Image src="/r1-logo-cropped.png" width={140} height={169} alt="R1 Car Wash emblem" className="inv-logo" priority unoptimized />
            <div className="inv-brand-copy">
              <Image src="/r1-wordmark-transparent.png" width={1359} height={211} alt="R1 Car Wash" className="inv-wordmark" priority unoptimized />
              <div className="inv-sub">PREMIUM CARE, PERFECT FINISH</div>
              <div className="inv-contact-row">
                <span className="inv-contact-item"><span className="inv-contact-icon" aria-hidden="true">☎</span><strong>9500651089</strong></span>
                <span className="inv-contact-divider" aria-hidden="true" />
                <span className="inv-contact-item"><span className="inv-contact-icon inv-instagram" aria-hidden="true">◎</span><span>@r1carwash_official</span></span>
              </div>
            </div>
          </div>
          <div className="inv-business-meta">
            <div className="inv-address-row"><span className="inv-meta-icon" aria-hidden="true">●</span><span>85/2 Dinnur, Denkanikottai Road, Amman Nagar, Hosur, Tamil Nadu – 635110</span></div>
            <div className="inv-hours-row"><span className="inv-meta-icon inv-clock" aria-hidden="true">◷</span><strong>8:00 AM – 9:00 PM</strong><span className="inv-hours-note">Open Daily</span></div>
          </div>
          </div>
          <div className="inv-title">
            <h2>INVOICE</h2>
            <div className="inv-meta">
              <div><strong>{historical ? "Reference" : "Invoice"}</strong> {inv.invoiceNumber}</div>
              <div><strong>Date</strong> {inv.invoiceDate}</div>
            </div>
          </div>
        </div>

        <div className="inv-details">
          <div className="inv-card">
            <div className="inv-card-title">Bill To</div>
            <div className="inv-row"><span className="l">Customer</span><span className="v">{inv.customerName}</span></div>
            <div className="inv-row"><span className="l">Phone</span><span className="v">{inv.customerPhone || "—"}</span></div>
            <div className="inv-row"><span className="l">Vehicle</span><span className="v">{inv.vehicleCategory}</span></div>
            <div className="inv-row"><span className="l">Vehicle No.</span><span className="v">{inv.vehicleNumber || "—"}</span></div>
          </div>
          <div className="inv-card">
            <div className="inv-card-title">Payment Status</div>
            <div className="inv-row"><span className="l">Pay Mode</span><span className="v">{paymentAllocations.length ? paymentAllocations.map((p) => `${p.method} ${rs(p.amount)}`).join(" + ") : inv.paymentMethod}</span></div>
            <div className="inv-row"><span className="l">Paid</span><span className="v">{rs(inv.paymentReceived)}</span></div>
            <span data-testid="invoice-status" className={`inv-status ${statusClass}`}>{historical ? "HISTORICAL PAID" : inv.paymentStatus}</span>
          </div>
        </div>

        <div className="inv-table-wrap">
          <table className="inv-table">
            <thead><tr><th className="c">#</th><th>Service</th><th className="rt">Rate (₹)</th><th className="c">Qty</th><th className="rt">Amount (₹)</th></tr></thead>
            <tbody>{items.map((item, index) => (
              <tr key={item.id}>
                <td className="c">{index + 1}</td>
                <td className="svc">{item.serviceName}</td>
                <td className="rt">{rs(item.price)}</td>
                <td className="c">{item.quantity}</td>
                <td className="rt">{rs(item.price * item.quantity)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>

        <div className="inv-bottom">
          <div className="inv-notes"><b>{historical ? "Historical Notes" : "Notes"}</b>
            {historical ? (historicalNotes || "No additional notes recorded.") : <>Please check your vehicle before leaving.<br />Thank you for choosing R1 Car Wash.</>}
          </div>
          <div className="inv-totals">
            <div className="inv-tr"><span>Subtotal</span><strong>{rs(subtotal)}</strong></div>
            <div className="inv-tr"><span>Discount</span><strong>{rs(inv.discount)}</strong></div>
            <div className="inv-tr grand"><span>TOTAL</span><span>{rs(inv.grandTotal)}</span></div>
            <div className="inv-tr"><span>Amount Paid</span><strong>{rs(inv.paymentReceived)}</strong></div>
            <div className="inv-tr balance"><span>BALANCE DUE</span><span>{rs(inv.balanceDue)}</span></div>
          </div>
        </div>

        <div className="inv-footer"><b>{historical ? "Historical service record" : "Thank you for choosing R1 Car Wash!"}</b><small>PREMIUM CARE • PERFECT FINISH</small></div>
      </article>
      <div className="inv-actions no-print">
        <InvoiceActions number={number} canEdit={!historical && s.role === "admin" && !cancelled}
          canCancel={s.role === "admin" && !cancelled}
          invoice={{
            invoiceNumber: inv.invoiceNumber, invoiceDate: inv.invoiceDate, customerName: inv.customerName,
            customerPhone: inv.customerPhone ?? "", vehicleCategory: inv.vehicleCategory, vehicleNumber: inv.vehicleNumber ?? "",
            paymentMethod: inv.paymentMethod, paymentReceived: inv.paymentReceived, paymentStatus: inv.paymentStatus,
            discount: inv.discount, grandTotal: inv.grandTotal, balanceDue: inv.balanceDue, subtotal,
            items: items.map((item) => ({ serviceName: item.serviceName, price: item.price, quantity: 1 }))
          }} />
      </div>
    </>
  );
}
