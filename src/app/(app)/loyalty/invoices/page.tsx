import { and, desc, eq, ilike, or } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db/client";
import { invoices, loyaltyCards, loyaltyRedemptions, loyaltyVisits } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";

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

  const visits = await db.select({ visit: loyaltyVisits, card: loyaltyCards, invoice: invoices })
    .from(loyaltyVisits).innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyVisits.loyaltyCardId))
    .leftJoin(invoices, eq(invoices.invoiceNumber, loyaltyVisits.invoiceNumber))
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
      eq(loyaltyRedemptions.redemptionType, "free_reward"),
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
        <form className="loyalty-customer-search loyalty-invoice-search" action="/loyalty/invoices" method="get">
          <input name="q" type="search" defaultValue={q}
            placeholder="Search visits, customers, cards, vehicles or invoices..."
            aria-label="Search loyalty customers and visits" className="r-input" />
          <button className="r-btn" type="submit">Search</button>
          {q && <Link className="r-btn r-btn-ghost" href="/loyalty/invoices">Clear</Link>}
        </form>
      )}

      {!cardFilter ? (
        <div className="loyalty-invoice-customer-grid">
            {cards.map((card) => (
              <Link className="loyalty-invoice-customer-card"
                href={"/loyalty/invoices?card=" + encodeURIComponent(card.cardNumber)} key={card.id}>
                <div className="loyalty-invoice-card-top">
                  <div><h3>{card.customerName}</h3><p>{card.customerPhone}</p></div>
                  <strong className="loyalty-invoice-card-number">{card.cardNumber}</strong>
                </div>
                <div className="loyalty-invoice-card-details">
                  <div><span>VEHICLE</span><strong>{card.vehicleNumber || "Not provided"}</strong></div>
                  <div><span>PLAN</span><strong>{planLabel(card.planType)}</strong></div>
                </div>
                <div className="loyalty-invoice-card-footer"><span>View wash history</span><span aria-hidden="true">→</span></div>
              </Link>
            ))}
            {cards.length === 0 && <p className="loyalty-invoice-empty">No loyalty customers found.</p>}
        </div>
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
              {visits.map(({ visit, card, invoice }) => {
                const cancelled = visit.isCancelled;
                const visitLabel = visit.visitType === "historical_paid" ? "Historical Paid" : planLabel(visit.visitType);
                const total = invoice ? invoice.grandTotal : visit.historicalAmount;
                const received = invoice ? invoice.paymentReceived : visit.historicalAmount;
                const method = invoice?.paymentMethod || (visit.visitType === "historical_paid" ? "Historical" : visitLabel);
                const status = cancelled ? "CANCELLED" : invoice?.paymentStatus?.toUpperCase() || (visit.visitType === "historical_paid" ? "PAID" : "RECORDED");
                const statusClass = status === "PAID" ? "is-paid" : status === "CANCELLED" ? "is-cancelled" : status === "UNPAID" || status === "PENDING" ? "is-unpaid" : "";
                const invoiceHref = visit.invoiceNumber || visit.historicalReference;
                const body = (
                  <>
                    <div className="loyalty-wash-card-top">
                      <strong className="loyalty-wash-invoice-number">{visit.invoiceNumber || visit.historicalReference || "Loyalty Visit"}</strong>
                      <span className={"loyalty-wash-payment-status " + statusClass}>{status}</span>
                    </div>
                    <p className="loyalty-wash-date">{visit.visitDate}{visit.serviceName ? " · " + visit.serviceName : ""}</p>
                    <div className="loyalty-wash-payment-grid">
                      <div><span>PAYMENT METHOD</span><strong>{method}</strong></div>
                      <div><span>AMOUNT RECEIVED</span><strong>{money(Number(received ?? 0))}</strong></div>
                    </div>
                    <div className="loyalty-wash-total">
                      <span>TOTAL SERVICE VALUE</span>
                      <strong>{total != null ? money(Number(total)) : "Not recorded"}</strong>
                    </div>
                    <span className="loyalty-wash-view-link">{cancelled ? "CANCELLED" : invoiceHref ? "View Invoice" : "Historical record"} <span aria-hidden="true">↗</span></span>
                  </>
                );
                return !cancelled && invoiceHref ? (
                  <Link className="loyalty-wash-history-card" href={"/invoices/" + encodeURIComponent(invoiceHref)} key={visit.id}>{body}</Link>
                ) : (
                  <article className={"loyalty-wash-history-card" + (cancelled ? " is-cancelled" : "")} key={visit.id}>{body}</article>
                );
              })}
              {visits.length === 0 && <p className="loyalty-invoice-empty">No loyalty visits have been recorded.</p>}
            </div>
          </section>

          <section className="loyalty-invoice-panel loyalty-redemption-history">
            <div className="loyalty-redemption-heading">
              <div className="loyalty-redemption-heading-title">
                <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 27V13M16 13 9 6M16 13l7-7M6 13h20v5a9 9 0 0 1-9 9h0a9 9 0 0 1-9-9z"/></svg>
                <h2>Redemption History</h2>
              </div>
              <span className="loyalty-redemption-count">{redemptions.length} {redemptions.length === 1 ? "record" : "records"}</span>
            </div>
            <p className="loyalty-redemption-description">Free loyalty rewards redeemed on this card.</p>
            {redemptions.length > 0 ? (
              <div className="loyalty-redemption-list">
                {redemptions.map(({ redemption, card }) => (
                  <article className="loyalty-redemption-item" key={redemption.id}>
                    <div className="loyalty-redemption-item-top">
                      <div className="loyalty-redemption-kind-icon" aria-hidden="true">✓</div>
                      <div className="loyalty-redemption-item-title">
                        <strong>Free Reward Wash</strong>
                        <span className="loyalty-redemption-date">
                          <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="5" width="14" height="12" rx="2"/><path d="M6 3v4M14 3v4M3 9h14"/></svg>
                          {redemption.redemptionDate}
                        </span>
                      </div>
                      <span className="loyalty-redemption-type-badge is-reward">FREE REWARD</span>
                    </div>
                    <div className="loyalty-redemption-item-details">
                      <div><span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 12l2-6h12l2 6v4h-2v-2H4v2H2zM5 6l1-3h8l1 3M5 12h.01M15 12h.01"/></svg>Vehicle</span><strong>{redemption.vehicleNumber || card.vehicleNumber || "—"}</strong></div>
                      <div><span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2 12 8l6 2-6 2-2 6-2-6-6-2 6-2z"/></svg>Service</span><strong>{redemption.serviceName || "Free Reward Wash"}</strong></div>
                    </div>
                    <div className="loyalty-redemption-item-footer">
                      <div className="loyalty-redemption-invoice-reference">
                        <span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2h7l4 4v12H5zM12 2v4h4M8 10h5M8 13h5"/></svg>Invoice</span>
                        <strong>{redemption.invoiceNumber || "—"}</strong>
                      </div>
                      {redemption.invoiceNumber && (
                        <Link className="loyalty-redemption-view-invoice" href={"/invoices/" + encodeURIComponent(redemption.invoiceNumber)}>
                          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1.5 10s3-5 8.5-5 8.5 5 8.5 5-3 5-8.5 5-8.5-5-8.5-5z"/><circle cx="10" cy="10" r="2.5"/></svg>
                          View Invoice <span aria-hidden="true">›</span>
                        </Link>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="loyalty-redemption-empty-state">
                <span className="loyalty-redemption-empty-icon" aria-hidden="true">↻</span>
                <strong>No redemptions yet</strong>
                <p>Free loyalty rewards will appear here after they are redeemed.</p>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
