import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { invoices, loyaltyCards, loyaltyPackages, loyaltyRedemptions, loyaltyVisits } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { loadCards, showsIndicator } from "@/lib/loyalty/queries";
import HistoricalActions from "./HistoricalActions";

export const dynamic = "force-dynamic";
const label = { active: "Active", completed: "Completed", expired: "Expired", inactive: "Inactive" } as const;
const money = (value: number) => `₹${value.toFixed(2)}`;
const prettyType = (value: string) => value.replaceAll("_", " ");

export default async function CardPage({ params }: { params: Promise<{ cardNumber: string }> }) {
  const s = await requireSession();
  const { cardNumber } = await params;
  const [row] = await db.select().from(loyaltyCards).where(eq(loyaltyCards.cardNumber, cardNumber.toUpperCase())).limit(1);
  if (!row) notFound();

  const card = (await loadCards(db, [row.customerPhone])).find((c) => c.id === row.id)!;
  const [visitRows, redemptions, packages] = await Promise.all([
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
        <p>Dedicated loyalty card profile and wash history</p>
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
            <div className="loyalty-detail-field"><span className="loyalty-detail-label">Status</span><span className={`loyalty-detail-status ${card.effective === "completed" ? "is-completed" : ""}`}>{label[card.effective].toUpperCase()}</span></div>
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
            <span className="loyalty-wallet-status">{label[card.effective].toUpperCase()}</span>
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

      <section className="r-panel loyalty-detail-panel">
        <h2>Wash History</h2>
        <div className="r-table-wrap"><table className="r-table loyalty-detail-history-table">
          <thead><tr><th>Date</th><th>Type</th><th>Service</th><th>Reference</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{visitRows.map(({ visit, invoice }) => {
            const amount = visit.historicalAmount ?? invoice?.grandTotal ?? null;
            const reference = visit.invoiceNumber ?? visit.historicalReference;
            const cancelled = visit.isCancelled || invoice?.paymentStatus === "CANCELLED";
            return (
              <tr key={visit.id} className={cancelled ? "is-cancelled" : undefined}>
                <td data-label="Date">{visit.visitDate}</td>
                <td data-label="Type">{prettyType(visit.visitType)}</td>
                <td data-label="Service">{visit.serviceName || "—"}</td>
                <td data-label="Reference">{reference ? (visit.invoiceNumber ? <Link href={`/invoices/${encodeURIComponent(visit.invoiceNumber)}`}>{reference}</Link> : reference) : "—"}</td>
                <td data-label="Amount">{amount == null ? "—" : money(amount)}</td>
                <td data-label="Status">{cancelled ? "Cancelled" : invoice?.paymentStatus ?? (visit.visitType === "historical_paid" ? "Historical" : "—")}</td>
                <td data-label="Actions">{s.role === "admin" && visit.visitType === "historical_paid" && !visit.isCancelled && visit.historicalReference
                  ? <HistoricalActions reference={visit.historicalReference} cardNumber={row.cardNumber} service={visit.serviceName} amount={visit.historicalAmount ?? 0} />
                  : "—"}</td>
              </tr>
            );
          })}
          {visitRows.length === 0 && <tr className="r-empty"><td colSpan={7}>No washes yet.</td></tr>}</tbody>
        </table></div>
      </section>

      <section className="r-panel loyalty-detail-panel">
        <h2>Redemption History</h2>
        <div className="loyalty-redemption-table-wrap"><table className="loyalty-redemption-table">
          <thead><tr><th>Date</th><th>Type</th><th>Invoice</th><th>Vehicle</th><th>Service</th></tr></thead>
          <tbody>{redemptions.map((redemption) => (
            <tr key={redemption.id}>
              <td data-label="Date">{redemption.redemptionDate}</td>
              <td data-label="Type">{prettyType(redemption.redemptionType)}</td>
              <td data-label="Invoice"><Link href={`/invoices/${encodeURIComponent(redemption.invoiceNumber)}`}>{redemption.invoiceNumber}</Link></td>
              <td data-label="Vehicle">{redemption.vehicleNumber}</td>
              <td data-label="Service">{redemption.serviceName}</td>
            </tr>
          ))}
          {redemptions.length === 0 && <tr><td colSpan={5} className="loyalty-redemption-empty">No redemptions yet.</td></tr>}</tbody>
        </table></div>
      </section>
    </div>
  );
}
