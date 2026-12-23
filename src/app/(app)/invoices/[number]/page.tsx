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

function InvoiceIcon({ type, className = "" }: { type: "receipt" | "tag" | "card" | "wallet"; className?: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" {...common}>
      {type === "receipt" && <><path d="M4 3.5h16v17l-3-2-3 2-2-2-2 2-3-2-3 2z" /><path d="M8 8h8M8 12h8" /></>}
      {type === "tag" && <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3.4 13.4a2 2 0 0 1 0-2.8l7.2-7.2A2 2 0 0 1 12 2.8h6a3.2 3.2 0 0 1 3.2 3.2v6a2 2 0 0 1-.6 1.4Z" /><circle cx="16.2" cy="7.8" r="1.1" /><path d="m8.5 15.5 3-3" /></>}
      {type === "card" && <><rect x="2.8" y="4.8" width="18.4" height="14.4" rx="2.2" /><path d="M3 9h18M7 14h4" /></>}
      {type === "wallet" && <><path d="M4 6.5h14a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z" /><path d="M3.5 7 16 3.5a2 2 0 0 1 2.5 1.9v1.1" /><path d="M20 11h-5a2 2 0 0 0 0 4h5z" /><circle cx="15.5" cy="13" r=".5" /></>}
    </svg>
  );
}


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
            <Image src="/r1-logo-cropped.png" width={140} height={169} alt="R1 Car Wash logo" className="inv-logo" priority unoptimized />
            <div className="inv-brand-copy">
              <h1 className="inv-name"><span className="brand-r">R1</span> CAR WASH</h1>
              <div className="inv-sub">PREMIUM CARE, PERFECT FINISH</div>
              <div className="inv-company">
                <strong>9500651089</strong> &nbsp;•&nbsp; @r1carwash_official &nbsp;•&nbsp; <span style={{ whiteSpace: "nowrap" }}>8:00 AM – 9:00 PM</span><br />
                85/2 DINNUR, Denkanikottai Rd, Amman Nagar, Hosur, Tamil Nadu – 635 110
              </div>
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
          <section className="inv-payment-overview" aria-label="Payment overview">
            <div className="inv-payment-heading">
              <div>
                <span className="inv-payment-kicker">R1 / BILLING</span>
                <h2>Payment Overview</h2>
              </div>
              <span data-testid="invoice-status" className={`inv-payment-paid ${statusClass}`}>{historical ? "HISTORICAL PAID" : inv.paymentStatus}</span>
            </div>

            <div className="inv-payment-top-grid">
              <div className="inv-payment-stat">
                <InvoiceIcon type="receipt" className="inv-payment-icon inv-payment-icon-red" />
                <div className="inv-payment-stat-copy">
                  <span>SUBTOTAL</span>
                  <strong>{rs(subtotal)}</strong>
                </div>
              </div>
              <div className="inv-payment-stat">
                <InvoiceIcon type="tag" className="inv-payment-icon inv-payment-icon-red" />
                <div className="inv-payment-stat-copy">
                  <span>DISCOUNT</span>
                  <strong>{rs(inv.discount)}</strong>
                </div>
              </div>
            </div>

            <div className="inv-payment-total">
              <span>TOTAL AMOUNT</span>
              <strong>{rs(inv.grandTotal)}</strong>
            </div>

            <div className="inv-payment-bottom-grid">
              <div className="inv-payment-bottom-card">
                <span className="inv-payment-bottom-label">PAYMENT METHOD</span>
                <div className="inv-payment-inline-value">
                  <InvoiceIcon type="card" className="inv-payment-icon inv-payment-icon-green" />
                  <strong>{paymentAllocations.length ? paymentAllocations.map((p) => p.method).join(" + ") : inv.paymentMethod}</strong>
                </div>
                <span className="inv-payment-success">{cancelled ? "Cancelled" : inv.paymentReceived > 0 ? "Successful" : "Pending"}</span>
              </div>
              <div className="inv-payment-bottom-card">
                <span className="inv-payment-bottom-label">BALANCE DUE</span>
                <div className="inv-payment-inline-value">
                  <InvoiceIcon type="wallet" className="inv-payment-icon inv-payment-icon-green" />
                  <strong className="inv-payment-balance-value">{rs(inv.balanceDue)}</strong>
                </div>
                <span className="inv-payment-settled">{inv.balanceDue <= 0 ? "Settled" : "Pending"}</span>
              </div>
            </div>
          </section>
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
