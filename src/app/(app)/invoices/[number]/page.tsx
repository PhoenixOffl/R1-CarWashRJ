import Image from "next/image";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/db/client";
import { invoiceItems, invoices, loyaltyCards, loyaltyVisits } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import InvoiceActions from "./InvoiceActions";

export const dynamic = "force-dynamic";
const rs = (n: number) => `₹${Math.round(n)}`;
const money = (n: number) => `₹${n.toFixed(2)}`;

export default async function InvoicePage({ params }: { params: Promise<{ number: string }> }) {
  const s = await requireSession();
  const { number } = await params;

  // Historical references are stored on loyalty visits, not in the invoices table.
  if (number.toUpperCase().startsWith("HIST-")) {
    const [record] = await db
      .select({ visit: loyaltyVisits, card: loyaltyCards })
      .from(loyaltyVisits)
      .innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyVisits.loyaltyCardId))
      .where(eq(loyaltyVisits.historicalReference, number))
      .limit(1);

    if (!record || record.visit.isCancelled || record.visit.historicalAmount == null) notFound();
    const { visit, card } = record;
    const amount = visit.historicalAmount;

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
              <h2>HISTORICAL BILL</h2>
              <div className="inv-meta">
                <div><strong>Reference</strong> {visit.historicalReference}</div>
                <div><strong>Service date</strong> {visit.visitDate}</div>
              </div>
            </div>
          </div>

          <div style={{ margin: "18px 35px 0", padding: "10px 14px", border: "1px solid #e2c9a0", background: "#fff8eb", color: "#79521b", fontSize: "12px", fontWeight: 700 }}>
            HISTORICAL RECORD — VIEW ONLY. This is a previously recorded service, not a newly generated regular invoice.
          </div>

          <div className="inv-details">
            <div className="inv-card">
              <div className="inv-card-title">Customer Details</div>
              <div className="inv-row"><span className="l">Customer</span><span className="v">{card.customerName}</span></div>
              <div className="inv-row"><span className="l">Phone</span><span className="v">{card.customerPhone || "—"}</span></div>
              <div className="inv-row"><span className="l">Vehicle</span><span className="v">{visit.vehicleCategory || card.vehicleCategory || "—"}</span></div>
              <div className="inv-row"><span className="l">Vehicle No.</span><span className="v">{card.vehicleNumber || "—"}</span></div>
            </div>
            <div className="inv-card">
              <div className="inv-card-title">Historical Payment</div>
              <div className="inv-row"><span className="l">Record type</span><span className="v">Historical Paid</span></div>
              <div className="inv-row"><span className="l">Amount</span><span className="v">{money(amount)}</span></div>
              <span data-testid="invoice-status" className="inv-status paid">HISTORICAL PAID</span>
            </div>
          </div>

          <div className="inv-table-wrap">
            <table className="inv-table">
              <thead><tr><th className="c">#</th><th>Service</th><th className="rt">Amount (₹)</th></tr></thead>
              <tbody><tr><td className="c">1</td><td className="svc">{visit.serviceName || "Wash"}</td><td className="rt">{money(amount)}</td></tr></tbody>
            </table>
          </div>

          <div className="inv-bottom">
            <div className="inv-notes"><b>Historical Notes</b>{visit.notes || "No additional notes recorded."}</div>
            <div className="inv-totals">
              <div className="inv-tr"><span>Record reference</span><strong>{visit.historicalReference}</strong></div>
              <div className="inv-tr grand"><span>TOTAL</span><span>{money(amount)}</span></div>
              <div className="inv-tr balance"><span>Record status</span><span>HISTORICAL PAID</span></div>
            </div>
          </div>
          <div className="inv-footer"><b>Historical service record</b><small>R1 CAR WASH • PREMIUM CARE • PERFECT FINISH</small></div>
        </article>
        <div className="inv-actions no-print">
          <Link className="r-btn r-btn-ghost" href="/loyalty/invoices">Back to Loyalty History</Link>
        </div>
      </>
    );
  }

  // Regular invoice flow remains unchanged.
  const [inv] = await db.select().from(invoices).where(eq(invoices.invoiceNumber, number)).limit(1);
  if (!inv) notFound();
  const items = await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceNumber, number));
  const cancelled = inv.paymentStatus === "CANCELLED";
  const subtotal = items.reduce((t, i) => t + i.price, 0);
  const statusClass = inv.paymentStatus === "PAID" ? "paid" : inv.paymentStatus === "UNPAID" ? "unpaid" : cancelled ? "cancelled" : "partial";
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
                85/2 DINNUR, Denkanikottai Rd, Amman Nagar, Hosur , Tamil Nadu – 635 110
              </div>
            </div>
          </div>
          <div className="inv-title">
            <h2>INVOICE</h2>
            <div className="inv-meta">
              <div><strong>Invoice</strong> {inv.invoiceNumber}</div>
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
            <div className="inv-row"><span className="l">Pay Mode</span><span className="v">{inv.paymentMethod}</span></div>
            <div className="inv-row"><span className="l">Paid</span><span className="v">{rs(inv.paymentReceived)}</span></div>
            <span data-testid="invoice-status" className={`inv-status ${statusClass}`}>{inv.paymentStatus}</span>
          </div>
        </div>

        <div className="inv-table-wrap">
          <table className="inv-table">
            <thead><tr><th className="c">#</th><th>Service</th><th className="rt">Rate (₹)</th><th className="c">Qty</th><th className="rt">Amount (₹)</th></tr></thead>
            <tbody>{items.map((i, n) => (
              <tr key={i.id}><td className="c">{n + 1}</td><td className="svc">{i.serviceName}</td><td className="rt">{rs(i.price)}</td><td className="c">1</td><td className="rt">{rs(i.price)}</td></tr>))}</tbody>
          </table>
        </div>

        <div className="inv-bottom">
          <div className="inv-notes"><b>Notes</b>Please check your vehicle before leaving.<br />Thank you for choosing R1 Car Wash.</div>
          <div className="inv-totals">
            <div className="inv-tr"><span>Subtotal</span><strong>{rs(subtotal)}</strong></div>
            <div className="inv-tr"><span>Discount</span><strong>{rs(inv.discount)}</strong></div>
            <div className="inv-tr grand"><span>TOTAL</span><span>{rs(inv.grandTotal)}</span></div>
            <div className="inv-tr"><span>Amount Paid</span><strong>{rs(inv.paymentReceived)}</strong></div>
            <div className="inv-tr balance"><span>BALANCE DUE</span><span>{rs(inv.balanceDue)}</span></div>
          </div>
        </div>

        <div className="inv-footer"><b>Thank you for choosing R1 Car Wash!</b><small>PREMIUM CARE • PERFECT FINISH</small></div>
      </article>
      <div className="inv-actions no-print">
        <InvoiceActions number={number} canEdit={s.role === "admin" && !cancelled} invoice={{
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
