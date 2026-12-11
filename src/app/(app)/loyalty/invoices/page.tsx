import { and, desc, eq, ilike, or } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db/client";
import { loyaltyCards, loyaltyRedemptions, loyaltyVisits } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { loadCards, showsIndicator } from "@/lib/loyalty/queries";

export const dynamic = "force-dynamic";

const money = (value: number) => "₹" + value.toFixed(2);
const planLabel = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

export default async function LoyaltyInvoices({ searchParams }: { searchParams: Promise<{ q?: string; card?: string }> }) {
  await requireSession();
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const cardFilter = (params.card ?? "").trim().toUpperCase();
  const like = "%" + q.replace(/[%_\\]/g, "\\$&") + "%";

  const cards = await db.select().from(loyaltyCards)
    .where(and(
      cardFilter ? eq(loyaltyCards.cardNumber, cardFilter) : undefined,
      q ? or(ilike(loyaltyCards.cardNumber, like), ilike(loyaltyCards.customerName, like),
        ilike(loyaltyCards.customerPhone, like), ilike(loyaltyCards.vehicleNumber, like),
        ilike(loyaltyCards.planType, like)) : undefined,
    ))
    .orderBy(desc(loyaltyCards.id)).limit(500);

  const cardViews = await loadCards(db, [...new Set(cards.map((card) => card.customerPhone))]);
  const cardViewById = new Map(cardViews.map((card) => [card.id, card]));

  const visits = await db.select({ visit: loyaltyVisits, card: loyaltyCards })
    .from(loyaltyVisits).innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyVisits.loyaltyCardId))
    .where(and(
      cardFilter ? eq(loyaltyCards.cardNumber, cardFilter) : undefined,
      q ? or(ilike(loyaltyCards.cardNumber, like), ilike(loyaltyCards.customerName, like),
        ilike(loyaltyCards.customerPhone, like), ilike(loyaltyCards.vehicleNumber, like),
        ilike(loyaltyVisits.invoiceNumber, like), ilike(loyaltyVisits.historicalReference, like),
        ilike(loyaltyVisits.serviceName, like), ilike(loyaltyVisits.visitType, like),
        ilike(loyaltyVisits.notes, like)) : undefined,
    ))
    .orderBy(desc(loyaltyVisits.visitDate), desc(loyaltyVisits.id)).limit(500);

  const redemptions = await db.select({ redemption: loyaltyRedemptions, card: loyaltyCards })
    .from(loyaltyRedemptions).innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyRedemptions.loyaltyCardId))
    .where(and(
      cardFilter ? eq(loyaltyCards.cardNumber, cardFilter) : undefined,
      q ? or(ilike(loyaltyCards.cardNumber, like), ilike(loyaltyCards.customerName, like),
        ilike(loyaltyCards.customerPhone, like), ilike(loyaltyRedemptions.vehicleNumber, like),
        ilike(loyaltyRedemptions.serviceName, like), ilike(loyaltyRedemptions.invoiceNumber, like),
        ilike(loyaltyRedemptions.redemptionType, like)) : undefined,
    ))
    .orderBy(desc(loyaltyRedemptions.redemptionDate), desc(loyaltyRedemptions.id)).limit(500);

  const selectedCard = cardFilter ? cards[0] : undefined;
  const redemptionByInvoice = new Map(redemptions.map(({ redemption }) => [redemption.invoiceNumber, redemption]));

  return (
    <>
      <nav className="loyalty-invoice-nav" aria-label="Loyalty pages">
        <Link href="/loyalty/dashboard" className="r-btn">Dashboard</Link>
        <Link href="/loyalty" className="r-btn">Cardholders</Link>
      </nav>
      {!cardFilter && (
        <form className="loyalty-invoice-search" action="/loyalty/invoices" method="get">
          <input name="q" type="search" defaultValue={q}
            placeholder="Search visits, customers, cards, vehicles or invoices..."
            aria-label="Search loyalty customers and visits" className="r-input" />
          <button className="r-btn r-btn-red" type="submit">Search</button>
          {q && <Link className="r-btn r-btn-ghost" href="/loyalty/invoices">Clear</Link>}
        </form>
      )}

      {!cardFilter ? (
        <section className="loyalty-invoice-panel">
          <div className="loyalty-invoice-section-heading">
            <div><h2>Loyalty Customers — Wash History</h2><p>Select a customer to view their recorded washes and invoice references.</p></div>
            <span className="loyalty-invoice-count">{cards.length} customers</span>
          </div>
          <div className="loyalty-invoice-customer-grid">
            {cards.map((card) => (
              <Link className="loyalty-invoice-customer-card"
                href={"/loyalty/invoices?card=" + encodeURIComponent(card.cardNumber)} key={card.id}>
                <div className="loyalty-invoice-card-top">
                  <div><h3>{card.customerName}</h3><p>{card.customerPhone}</p></div>
                  <div className="loyalty-invoice-card-badges">
                    <strong className="loyalty-invoice-card-number">{card.cardNumber}</strong>
                    {(() => { const view = cardViewById.get(card.id); return view && showsIndicator(view) ? <span className="lc-badge">LC</span> : null; })()}
                  </div>
                </div>
                <div className="loyalty-invoice-card-details">
                  <div><span>VEHICLE</span><strong>{card.vehicleNumber || "—"}</strong></div>
                  <div><span>CATEGORY</span><strong>{card.vehicleCategory || "—"}</strong></div>
                  <div><span>PLAN</span><strong>{card.planType === "prepaid" ? "Prepaid" : "Pay-per-wash"}</strong></div>
                  <div><span>STATUS</span><strong className={`customer-status customer-status-${cardViewById.get(card.id)?.effective ?? "inactive"}`}>{(cardViewById.get(card.id)?.effective ?? "inactive").replace(/^./, (c) => c.toUpperCase())}</strong></div>
                  <div><span>{card.planType === "prepaid" ? "PREPAID CREDITS" : "PAID WASHES"}</span><strong>{card.planType === "prepaid" ? `${cardViewById.get(card.id)?.creditsRemaining ?? card.prepaidCreditsRemaining} remaining` : `${Math.min(cardViewById.get(card.id)?.paidVisits ?? card.previousPaidVisits, 5)} / 5`}</strong></div>
                  <div><span>STARTED</span><strong>{card.startDate || "—"}</strong></div>
                </div>
                <div className="loyalty-invoice-card-footer"><span>Expires {card.expiryDate || "Not set"}</span><span aria-hidden="true">View customer →</span></div>
              </Link>
            ))}
            {cards.length === 0 && <p className="loyalty-invoice-empty">No loyalty customers found.</p>}
          </div>
        </section>
      ) : selectedCard ? (
        <section className="loyalty-invoice-panel loyalty-selected-customer">
          <div className="loyalty-selected-heading">
            <div><p className="loyalty-selected-eyebrow">CUSTOMER WASH HISTORY</p><h2>{selectedCard.customerName}</h2>
              <span className="loyalty-selected-card-number">{selectedCard.cardNumber}</span></div>
            <Link className="loyalty-all-customers" href="/loyalty/invoices">← All customers</Link>
          </div>
          <div className="loyalty-selected-details">
            <div><span>Phone</span><strong>{selectedCard.customerPhone || "Not provided"}</strong></div>
            <div><span>Vehicle</span><strong>{selectedCard.vehicleNumber || "Not provided"}</strong></div>
            <div><span>Plan</span><strong>{planLabel(selectedCard.planType)}</strong></div>
            <div><span>Category</span><strong>{selectedCard.vehicleCategory || "Not set"}</strong></div>
          </div>
        </section>
      ) : (
        <section className="loyalty-invoice-panel"><p className="loyalty-invoice-empty">Loyalty card not found.</p>
          <Link className="loyalty-all-customers" href="/loyalty/invoices">← All customers</Link></section>
      )}

      {cardFilter && (
        <>
          <section className="loyalty-invoice-panel">
            <div className="loyalty-invoice-section-heading"><div><h2>Recorded Loyalty Visits</h2>
              <p>Open a valid invoice reference to view the full invoice.</p></div><span className="loyalty-invoice-count">{visits.length} visits</span></div>
            <div className="loyalty-visit-cards">
              {visits.map(({ visit, card }) => {
                const cancelled = visit.isCancelled;
                const redemption = visit.invoiceNumber ? redemptionByInvoice.get(visit.invoiceNumber) : undefined;
                const amount = visit.historicalAmount != null ? money(visit.historicalAmount)
                  : redemption ? (redemption.redemptionType === "free_reward" ? "Free reward" : "Prepaid") : undefined;
                const visitLabel = visit.visitType === "historical_paid" ? "Historical Paid" : planLabel(visit.visitType);
                const body = (
                  <>
                    <div className="loyalty-visit-card-header">
                      <span className="loyalty-visit-invoice-number">{visit.invoiceNumber || visit.historicalReference || "Loyalty Visit"}</span>
                      <span className={"loyalty-visit-status" + (cancelled ? " is-cancelled" : "")}>
                        {cancelled ? "CANCELLED" : visit.invoiceNumber ? "INVOICE" : visitLabel.toUpperCase()}
                      </span>
                    </div>
                    <p className="loyalty-visit-date">{visit.visitDate}</p>
                    <div className="loyalty-visit-detail"><span>Vehicle</span><strong>{card.vehicleNumber || "—"}</strong></div>
                    <div className="loyalty-visit-detail"><span>Service</span><strong>{visit.serviceName || "—"}</strong></div>
                    <div className="loyalty-visit-detail"><span>Customer</span><strong>{card.customerName}</strong></div>
                    <div className="loyalty-visit-detail"><span>Phone</span><strong>{card.customerPhone || "—"}</strong></div>
                    <div className="loyalty-visit-detail"><span>Visit type</span><strong>{visitLabel}</strong></div>
                    {amount && <div className="loyalty-visit-total"><span>Total</span><strong>{amount}</strong></div>}
                    {visit.notes && <div className="loyalty-visit-detail"><span>Notes</span><strong>{visit.notes}</strong></div>}
                    <div className="loyalty-visit-action">{cancelled ? "CANCELLED" : visit.invoiceNumber ? "View invoice →" : visit.historicalReference ? "View historical invoice →" : "Historical record"}</div>
                  </>
                );
                return !cancelled && visit.invoiceNumber ? (
                  <Link className="loyalty-visit-card" href={"/invoices/" + encodeURIComponent(visit.invoiceNumber)} key={visit.id}>{body}</Link>
                ) : !cancelled && visit.historicalReference ? (
                  <Link className="loyalty-visit-card" href={"/invoices/" + encodeURIComponent(visit.historicalReference)} key={visit.id}>{body}</Link>
                ) : (
                  <article className={"loyalty-visit-history-entry" + (cancelled ? " is-cancelled" : "")} key={visit.id}>{body}</article>
                );
              })}
              {visits.length === 0 && <p className="loyalty-invoice-empty">No loyalty visits have been recorded.</p>}
            </div>
          </section>

          <section className="loyalty-invoice-panel">
            <div className="loyalty-invoice-section-heading"><div><h2>Reward and Prepaid Redemptions</h2>
              <p>Recorded free-reward and prepaid wash usage.</p></div><span className="loyalty-invoice-count">{redemptions.length} redemptions</span></div>
            <div className="loyalty-redemption-table-wrap">
              <table className="loyalty-redemption-table">
                <thead><tr><th>Date</th><th>Card</th><th>Customer</th><th>Type</th><th>Vehicle</th><th>Service</th><th>Invoice / Reference</th></tr></thead>
                <tbody>
                  {redemptions.map(({ redemption, card }) => (
                    <tr key={redemption.id}>
                      <td data-label="Date">{redemption.redemptionDate}</td><td data-label="Card">{card.cardNumber}</td>
                      <td data-label="Customer">{card.customerName}</td><td data-label="Type">{planLabel(redemption.redemptionType)}</td>
                      <td data-label="Vehicle">{redemption.vehicleNumber || "—"}</td><td data-label="Service">{redemption.serviceName || "—"}</td>
                      <td data-label="Invoice / Reference">{redemption.redemptionType === "free_reward"
                        ? "LC-" + card.cardNumber.split("-").at(-1) : redemption.invoiceNumber}</td>
                    </tr>
                  ))}
                  {redemptions.length === 0 && <tr><td colSpan={7} className="loyalty-redemption-empty">No redemptions have been recorded.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
