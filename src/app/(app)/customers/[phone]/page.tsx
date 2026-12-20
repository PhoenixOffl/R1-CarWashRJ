import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { customers, invoices } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { loadCards, showsIndicator } from "@/lib/loyalty/queries";

export const dynamic = "force-dynamic";
const label = { active: "Active", completed: "Completed", expired: "Expired", inactive: "Inactive" } as const;

export default async function CustomerDetails({ params }: { params: Promise<{ phone: string }> }) {
  await requireSession();
  const { phone } = await params;
  const [c] = await db.select().from(customers).where(eq(customers.customerPhone, phone)).limit(1);
  if (!c) notFound();
  const inv = await db.select().from(invoices).where(eq(invoices.customerPhone, phone)).orderBy(desc(invoices.id));
  const cards = await loadCards(db, [phone]);
  const anyActive = cards.some(showsIndicator);
  const paidInvoices = inv.filter((i) => i.paymentStatus !== "CANCELLED");
  const spent = paidInvoices.reduce((t, i) => t + i.paymentReceived, 0);
  const visits = paidInvoices.length;
  const plates = [...new Set(inv.map((i) => i.vehicleNumber).filter(Boolean))];

  return (
    <div className="customer-detail-page">
      <section className="customer-detail-hero">
        <div className="customer-detail-heading">
          <div>
            <span className="customer-detail-kicker">CUSTOMER PROFILE</span>
            <h2>{c.customerName}</h2>
          </div>
          {anyActive && <span data-testid="lc-indicator" className="customer-detail-lc" title="Active loyalty card">✓ LC ACTIVE</span>}
        </div>
        <a className="customer-detail-phone" href={`tel:${c.customerPhone}`}>
          <span className="customer-detail-phone-icon" aria-hidden="true">☎</span>
          <span><small>PHONE NUMBER</small><strong>{c.customerPhone}</strong></span>
          <span className="customer-detail-call-label">Call</span>
        </a>
        <div className="customer-detail-stats">
          <div className="customer-detail-stat"><span aria-hidden="true">♧</span><strong>{visits}</strong><small>TOTAL VISITS</small></div>
          <div className="customer-detail-stat"><span aria-hidden="true">₹</span><strong>₹{spent.toFixed(2)}</strong><small>TOTAL SPENT</small></div>
          <div className="customer-detail-stat"><span aria-hidden="true">▣</span><strong>{plates.length}</strong><small>VEHICLES</small></div>
        </div>
      </section>

      <section className="customer-detail-section">
        <div className="customer-detail-section-heading"><div><h2>Vehicles</h2><p>Vehicles registered under this customer</p></div><span>{plates.length} {plates.length === 1 ? "vehicle" : "vehicles"}</span></div>
        {plates.length ? <div className="customer-vehicle-grid">{plates.map((v) => {
          const vehicleInvoice = inv.find((i) => i.vehicleNumber === v);
          return <div className="customer-vehicle-card" key={v}><span className="customer-vehicle-icon" aria-hidden="true">🚘</span><div><strong>{v}</strong><small>{vehicleInvoice?.vehicleCategory || "Registered vehicle"}</small></div></div>;
        })}</div> : <p className="r-muted">No vehicles registered.</p>}
      </section>

      <section className="customer-detail-section">
        <div className="customer-detail-section-heading"><div><h2>Loyalty Memberships</h2><p>Membership cards and wash progress</p></div><span>{cards.length} {cards.length === 1 ? "card" : "cards"}</span></div>
        {cards.length === 0 ? <p className="r-muted">No loyalty cards.</p> : <div className="customer-loyalty-grid">{cards.map((k) => (
          <article className="customer-loyalty-card" key={k.id} data-card-status={k.effective}>
            <div className="customer-loyalty-top"><div><small>PHYSICAL CARD</small><h3>{k.cardNumber}</h3></div><span className={`customer-loyalty-status status-${k.effective}`}>{label[k.effective]}</span></div>
            <div className="customer-loyalty-meta"><div><small>PLAN</small><strong>{k.plan === "prepaid" ? "Prepaid" : "Pay Per Wash"}</strong></div><div><small>VEHICLE</small><strong>{k.vehicleNumber}</strong><span>{k.vehicleCategory}</span></div></div>
            <div className="customer-loyalty-progress"><div><small>{k.plan === "prepaid" ? "PREPAID CREDITS" : "PAID WASHES"}</small><strong>{k.plan === "prepaid" ? `${k.creditsRemaining} remaining` : `${k.paidVisits} / 5`}</strong></div>{k.expiryDate && <div><small>EXPIRES</small><strong>{k.expiryDate}</strong></div>}</div>
            <Link href={`/loyalty/${k.cardNumber}`} className="customer-detail-link">View loyalty card <span aria-hidden="true">→</span></Link>
          </article>
        ))}</div>}
      </section>

      <section className="customer-detail-section">
        <div className="customer-detail-section-heading"><div><h2>Invoice History</h2><p>Previous services and payments</p></div><span>{inv.length} invoices</span></div>
        {inv.length === 0 ? <p className="r-muted">No invoice history found for this customer.</p> : <div className="r-table-wrap"><table className="r-table"><thead><tr><th>Invoice</th><th>Date</th><th>Vehicle</th><th>Service</th><th>Total</th><th>Status</th></tr></thead><tbody>{inv.map((i) => <tr key={i.id}><td data-label="Invoice"><Link href={`/invoices/${i.invoiceNumber}`}>{i.invoiceNumber}</Link></td><td data-label="Date">{i.invoiceDate}</td><td data-label="Vehicle">{i.vehicleNumber || "-"}</td><td data-label="Service">{i.service}</td><td data-label="Total">₹{i.grandTotal.toFixed(2)}</td><td data-label="Status" className="r-status">{i.paymentStatus}</td></tr>)}</tbody></table></div>}
      </section>
      <div className="customer-detail-back"><Link href="/customers" className="r-btn">← Back to Customers</Link></div>
    </div>
  );
}
