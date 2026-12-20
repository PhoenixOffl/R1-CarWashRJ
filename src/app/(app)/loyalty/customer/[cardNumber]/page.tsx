import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { invoices, loyaltyCards, loyaltyPackages, loyaltyRedemptions, loyaltyVisits } from "@/db/schema";
import { loadCards, showsIndicator } from "@/lib/loyalty/queries";

export const dynamic = "force-dynamic";
const label = { active: "Active", completed: "Completed", expired: "Expired", inactive: "Inactive" } as const;
const money = (value: number) => `₹${value.toFixed(2)}`;
const prettyType = (value: string) => value.replaceAll("_", " ");

export default async function CardPage({ params }: { params: Promise<{ cardNumber: string }> }) {
  const { cardNumber } = await params;
  const [row] = await db.select().from(loyaltyCards).where(eq(loyaltyCards.cardNumber, cardNumber.toUpperCase())).limit(1);
  if (!row) notFound();

  const card = (await loadCards(db, [row.customerPhone])).find((c) => c.id === row.id)!;
  const [visitRows, redemptionRows, packages] = await Promise.all([
    db.select({ visit: loyaltyVisits, invoice: invoices })
      .from(loyaltyVisits)
      .leftJoin(invoices, eq(loyaltyVisits.invoiceNumber, invoices.invoiceNumber))
      .where(eq(loyaltyVisits.loyaltyCardId, row.id))
      .orderBy(desc(loyaltyVisits.visitDate), desc(loyaltyVisits.id)),
    db.select().from(loyaltyRedemptions)
      .where(eq(loyaltyRedemptions.loyaltyCardId, row.id))
      .orderBy(desc(loyaltyRedemptions.redemptionDate), desc(loyaltyRedemptions.invoiceNumber)),
    db.select().from(loyaltyPackages).where(eq(loyaltyPackages.loyaltyCardId, row.id)).orderBy(desc(loyaltyPackages.purchaseDate)),
  ]);

  // Redemption History is reserved for free loyalty rewards actually redeemed.
  // Prepaid credit usage is tracked in the Loyalty Wallet, not as a reward redemption.
  const redemptions = redemptionRows.filter((redemption) => redemption.redemptionType === "free_reward");

  // Keep the original Flask summary rules: only PAID invoice washes count as paid,
  // while prepaid service-credit value excludes cancelled invoices.
  const amountPaid = visitRows.reduce((total, { visit, invoice }) =>
    total + (visit.visitType === "paid" && invoice?.paymentStatus === "PAID" ? invoice.paymentReceived : 0), 0);
  const serviceCreditValue = visitRows.reduce((total, { visit, invoice }) =>
    total + (visit.visitType === "prepaid" && invoice && invoice.paymentStatus !== "CANCELLED" ? invoice.loyaltyCredit : 0), 0);
  const historicalPaidAmount = visitRows.reduce((total, { visit }) =>
    total + (visit.visitType === "historical_paid" ? visit.historicalAmount ?? 0 : 0), 0);
  const prepaidCreditsUsed = visitRows.filter(({ visit, invoice }) => !visit.isCancelled && (visit.visitType === "historical_paid" || (visit.visitType === "prepaid" && invoice?.paymentStatus !== "CANCELLED"))).length;
  const prepaidPackage = packages[0];
  const prepaidCreditsPurchased = prepaidPackage?.washesPurchased ?? (prepaidCreditsUsed + row.prepaidCreditsRemaining);
  const prepaidUsagePercent = prepaidCreditsPurchased > 0 ? Math.round((prepaidCreditsUsed / prepaidCreditsPurchased) * 100) : 0;
  const freeRewardRedeemed = redemptions.some((r) => r.redemptionType === "free_reward");
  const progress = freeRewardRedeemed ? 5 : Math.min(Math.max(row.previousPaidVisits, 0), 5);

  return (
    <div className="loyalty-customer-details-page">
      <header className="loyalty-detail-heading">
        <h1>{row.customerName}</h1>
        <p>Customer profile and loyalty account overview</p>
      </header>

      <section className="loyalty-detail-overview-grid">
        <div className="r-panel loyalty-detail-panel loyalty-detail-wide-panel">
          <h2>Customer Information</h2>
          <div className="loyalty-detail-info-grid">
            <div className="loyalty-detail-field"><span className="loyalty-detail-label">Customer name</span><span className="loyalty-detail-value">{row.customerName}</span></div>
            <div className="loyalty-detail-field"><span className="loyalty-detail-label">Phone number</span><span className="loyalty-detail-value">{row.customerPhone}</span></div>
            <div className="loyalty-detail-field"><span className="loyalty-detail-label">Vehicle number</span><span className="loyalty-detail-value">{row.vehicleNumber || "?"}</span></div>
            <div className="loyalty-detail-field"><span className="loyalty-detail-label">Vehicle category</span><span className="loyalty-detail-value">{row.vehicleCategory || "?"}</span></div>
          </div>
        </div>
        <div className="r-panel loyalty-detail-panel loyalty-detail-wide-panel">
          <h2>Physical Loyalty Card</h2>
          <div className="loyalty-detail-info-grid">
            <div className="loyalty-detail-field"><span className="loyalty-detail-label">Card number</span><span className="loyalty-detail-value">{row.cardNumber}</span></div>
            <div className="loyalty-detail-field"><span className="loyalty-detail-label">Plan type</span><span className="loyalty-detail-value">{row.planType === "prepaid" ? "Prepaid" : "Pay Per Wash"}</span></div>
            <div className="loyalty-detail-field"><span className="loyalty-detail-label">Status</span><span className={`loyalty-detail-status is-${card.effective}`}>{label[card.effective].toUpperCase()}</span></div>
            <div className="loyalty-detail-field"><span className="loyalty-detail-label">Start date</span><span className="loyalty-detail-value">{row.startDate}</span></div>
            <div className="loyalty-detail-field"><span className="loyalty-detail-label">Expiry date</span><span className="loyalty-detail-value">{row.expiryDate}</span></div>
          </div>
        </div>

      </section>

            <section className="r-panel loyalty-detail-wallet">
        <div className="loyalty-wallet-heading">
          <div>
            <span className="loyalty-wallet-eyebrow">R1 MEMBERSHIP</span>
            <h2>Loyalty Wallet</h2>
          </div>
          <span className="loyalty-wallet-card-number">{row.cardNumber}</span>
        </div>
        <div className="loyalty-wallet-surface">
          <div className="loyalty-wallet-plan-row">
            <span>{row.planType === "prepaid" ? "PREPAID PACKAGE" : "PAY PER WASH"} </span>
            <span className={`loyalty-wallet-status is-${card.effective}`}>{label[card.effective].toUpperCase()}</span>
          </div>
          {row.planType === "prepaid" ? (
            <>
              <div className="loyalty-wallet-balance"><strong>{row.prepaidCreditsRemaining}</strong><span>credits remaining</span></div>
              <div className="loyalty-wallet-stats">
                <div><span>Purchased</span><strong>{prepaidCreditsPurchased}</strong></div>
                <div><span>Used</span><strong>{prepaidCreditsUsed}</strong></div>
                <div><span>Remaining</span><strong>{row.prepaidCreditsRemaining}</strong></div>
              </div>
              <div className="loyalty-wallet-progress loyalty-wallet-prepaid-progress" role="progressbar" aria-label="Prepaid package usage" aria-valuemin={0} aria-valuemax={prepaidCreditsPurchased} aria-valuenow={prepaidCreditsUsed}>
                <span style={{ width: `${prepaidUsagePercent}%` }} />
              </div>
              <div className="loyalty-wallet-progress-caption"><span>{prepaidCreditsUsed} used</span><span>{prepaidCreditsPurchased} purchased</span></div>
              {freeRewardRedeemed && (
                <div className="loyalty-wallet-reward-complete">
                  Free wash reward redeemed on {redemptions[0]?.redemptionDate}
                </div>
              )}
              <div className="loyalty-wallet-financials">
                <div><span>Package amount paid</span><strong>{prepaidPackage ? money(prepaidPackage.amountPaid) : "Not recorded"}</strong></div>
                <div><span>Service value redeemed</span><strong>{money(serviceCreditValue)}</strong></div>
              </div>
            </>
          ) : (
            <>
              <div className="loyalty-wallet-balance"><strong>{progress}<span className="loyalty-wallet-denominator"> / 5</span></strong><span>paid washes completed</span></div>
              {freeRewardRedeemed ? (
                <div className="loyalty-wallet-reward-complete">Free wash reward redeemed on {redemptions.find((r) => r.redemptionType === "free_reward")?.redemptionDate}</div>
              ) : (
                <>
                  <div className="loyalty-wallet-progress" role="progressbar" aria-label="Paid wash reward progress" aria-valuemin={0} aria-valuemax={5} aria-valuenow={progress}>
                    {Array.from({ length: 5 }, (_, index) => <span key={index} className={index < progress ? "is-complete" : ""} />)}
                  </div>
                  <div className="loyalty-wallet-progress-caption"><span>{progress} of 5 paid washes</span><span>{Math.max(5 - progress, 0)} to reward</span></div>
                  <p className="loyalty-wallet-reward-hint">{Math.max(5 - progress, 0)} more paid washes to unlock your 6th wash free.</p>
                </>
              )}
              <div className="loyalty-wallet-financials loyalty-wallet-single-financial">
                <div><span>Amount received for paid loyalty washes</span><strong>{money(amountPaid + historicalPaidAmount)}</strong></div>
              </div>
            </>
          )}
        </div>
      </section>

      {row.historyNotes && <p className="r-muted loyalty-detail-history-notes">{row.historyNotes}</p>}

      <Link className="loyalty-invoice-shortcut" href={`/loyalty/invoices?card=${encodeURIComponent(row.cardNumber)}`}>
        <div className="loyalty-invoice-shortcut-heading">
          <h2>Customer Invoices</h2>
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 3.5h16a2 2 0 0 1 2 2v23l-5-3-5 3-5-3-5 3v-23a2 2 0 0 1 2-2Z"/><path d="M12 11h8M12 16h8"/></svg>
        </div>
        <p>View all paid and unpaid invoices for this customer.</p>
        <div className="loyalty-invoice-shortcut-action"><span>View Invoice History</span><span aria-hidden="true">→</span></div>
      </Link>

      <section className="r-panel loyalty-detail-panel loyalty-redemption-history">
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
            {redemptions.map((redemption) => (
              <article className="loyalty-redemption-item" key={redemption.id}>
                <div className="loyalty-redemption-item-top">
                  <div className="loyalty-redemption-kind-icon" aria-hidden="true">✓</div>
                  <div className="loyalty-redemption-item-title">
                    <strong>{redemption.redemptionType === "free_reward" ? "Free Reward Wash" : prettyType(redemption.redemptionType)}</strong>
                    <span className="loyalty-redemption-date">
                      <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="5" width="14" height="12" rx="2"/><path d="M6 3v4M14 3v4M3 9h14"/></svg>
                      {redemption.redemptionDate}
                    </span>
                  </div>
                  <span className={`loyalty-redemption-type-badge ${redemption.redemptionType === "free_reward" ? "is-reward" : "is-prepaid"}`}>
                    {redemption.redemptionType === "free_reward" ? "FREE REWARD" : "PREPAID"}
                  </span>
                </div>
                <div className="loyalty-redemption-item-details">
                  <div><span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 12l2-6h12l2 6v4h-2v-2H4v2H2zM5 6l1-3h8l1 3M5 12h.01M15 12h.01"/></svg>Vehicle</span><strong>{redemption.vehicleNumber || "—"}</strong></div>
                  <div><span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2 12 8l6 2-6 2-2 6-2-6-6-2 6-2z"/></svg>Service</span><strong>{redemption.serviceName || "—"}</strong></div>
                </div>
                <div className="loyalty-redemption-item-footer">
                  <div className="loyalty-redemption-invoice-reference">
                    <span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2h7l4 4v12H5zM12 2v4h4M8 10h5M8 13h5"/></svg>Invoice</span>
                    <strong>{redemption.invoiceNumber}</strong>
                  </div>
                  <Link className="loyalty-redemption-view-invoice" href={`/invoices/${encodeURIComponent(redemption.invoiceNumber)}`}>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M1.5 10s3-5 8.5-5 8.5 5 8.5 5-3 5-8.5 5-8.5-5-8.5-5z"/><circle cx="10" cy="10" r="2.5"/></svg>
                    View Invoice <span aria-hidden="true">›</span>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="loyalty-redemption-empty-state">
            <span className="loyalty-redemption-empty-icon" aria-hidden="true">↻</span>
            <strong>No redemptions yet</strong>
            <p>Reward and prepaid wash redemptions will appear here.</p>
          </div>
        )}
      </section>
    </div>
  );
}
