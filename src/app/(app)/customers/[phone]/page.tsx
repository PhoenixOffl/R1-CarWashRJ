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
        <div className="customer-detail-section-heading"><div><h2>Loyalty Cards</h2><p>Membership cards and wash progress</p></div><span>{cards.length} {cards.length === 1 ? "card" : "cards"}</span></div>
        <div className="loyalty-customer-grid">
          {cards.map((k) => (
            <Link className="loyalty-customer-card" href={`/loyalty/customer/${encodeURIComponent(k.cardNumber)}`} key={k.id}>
              <div className="customer-card-top">
                <div className="customer-card-identity">
                  <h3>{c.customerName}</h3>
                  <span>{k.customerPhone}</span>
                </div>
                <div className="customer-card-badges">
                  <span className={`customer-state-badge customer-state-${k.effective}`}>{label[k.effective]}</span>
                </div>
              </div>
              <div className="customer-card-main">
                <div><span>Physical card</span><strong>{k.cardNumber}</strong></div>
                <div><span>Plan</span><strong>{k.plan === "prepaid" ? "Prepaid" : "Pay Per Wash"}</strong></div>
                <div><span>Vehicle</span><strong>{k.vehicleNumber || "—"}</strong><small className="customer-card-category">{k.vehicleCategory || "—"}</small></div>
                <div><span>{k.plan === "prepaid" ? "Prepaid credits" : "Paid washes"}</span><strong>{k.plan === "prepaid" ? `${k.creditsRemaining} remaining` : `${k.rewardTaken ? 5 : Math.min(k.paidVisits, 5)} / 5`}</strong></div>
              </div>
              <div className="customer-card-footer">
                <span>Expires {k.expiryDate || "Not set"}</span>
                <span className="customer-card-arrow">View loyalty card →</span>
              </div>
            </Link>
          ))}
          {cards.length === 0 && <div className="loyalty-customer-empty">No loyalty cards found.</div>}
        </div>
      </section>

      <section className="customer-detail-section">
        <div className="customer-detail-section-heading"><div><h2>Invoice History</h2><p>Previous services and payments</p></div><span>{inv.length} {inv.length === 1 ? "invoice" : "invoices"}</span></div>
        {inv.length === 0 ? <p className="r-muted">No invoice history found for this customer.</p> : <div className="customer-invoice-list">
          {inv.map((i) => (
            <Link className="customer-invoice-card" href={`/invoices/${encodeURIComponent(i.invoiceNumber)}`} key={i.id}>
              <div className="customer-invoice-top">
                <div><small>INVOICE</small><strong>{i.invoiceNumber}</strong></div>
                <span className={i.paymentStatus === "CANCELLED" ? "customer-invoice-status is-cancelled" : i.paymentStatus === "PAID" ? "customer-invoice-status is-paid" : "customer-invoice-status"}>{i.paymentStatus}</span>
              </div>
              <div className="customer-invoice-meta">
                <div><small>DATE</small><strong>{i.invoiceDate}</strong></div>
                <div><small>VEHICLE</small><strong>{i.vehicleNumber || "—"}</strong></div>
                <div><small>SERVICE</small><strong>{i.service}</strong></div>
              </div>
              <div className="customer-invoice-footer">
                <strong>₹{i.grandTotal.toFixed(2)}</strong>
                <span className="customer-invoice-view">View invoice →</span>
              </div>
            </Link>
          ))}
        </div>}
      </section>

      <div className="customer-detail-back"><Link href="/customers" className="r-btn">← Back to Customers</Link></div>
    </div>
  );
}
