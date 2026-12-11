import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { invoices, loyaltyCards, loyaltyRedemptions, loyaltyVisits } from "@/db/schema";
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
  const [visitRows, redemptions] = await Promise.all([
    db.select({ visit: loyaltyVisits, invoice: invoices })
      .from(loyaltyVisits)
      .leftJoin(invoices, eq(loyaltyVisits.invoiceNumber, invoices.invoiceNumber))
      .where(eq(loyaltyVisits.loyaltyCardId, row.id))
      .orderBy(desc(loyaltyVisits.visitDate), desc(loyaltyVisits.id)),
    db.select().from(loyaltyRedemptions)
      .where(eq(loyaltyRedemptions.loyaltyCardId, row.id))
      .orderBy(desc(loyaltyRedemptions.redemptionDate), desc(loyaltyRedemptions.invoiceNumber)),
  ]);

  // Keep the original Flask summary rules: only PAID invoice washes count as paid,
  // while prepaid service-credit value excludes cancelled invoices.
  const amountPaid = visitRows.reduce((total, { visit, invoice }) =>
    total + (visit.visitType === "paid" && invoice?.paymentStatus === "PAID" ? invoice.paymentReceived : 0), 0);
  const serviceCreditValue = visitRows.reduce((total, { visit, invoice }) =>
    total + (visit.visitType === "prepaid" && invoice && invoice.paymentStatus !== "CANCELLED" ? invoice.loyaltyCredit : 0), 0);
  const historicalPaidAmount = visitRows.reduce((total, { visit }) =>
    total + (visit.visitType === "historical_paid" ? visit.historicalAmount ?? 0 : 0), 0);
  const prepaidCreditsUsed = redemptions.filter((r) => r.redemptionType === "prepaid").length;
  const freeRewardRedeemed = redemptions.some((r) => r.redemptionType === "free_reward");
  const progress = freeRewardRedeemed ? 5 : Math.min(Math.max(row.previousPaidVisits, 0), 5);

  return (
    <div className="loyalty-customer-details-page">
      <div className="r-profile">
        <h2>{row.cardNumber}{showsIndicator(card) && <span data-testid="lc-indicator" className="lc-badge" style={{ marginLeft: 0 }}>LC</span>}
          <span data-testid="card-status" className="r-muted" style={{ fontSize: 14, fontWeight: 700 }}>{label[card.effective]}</span></h2>
        <div className="r-info">
          <div className="r-info-item"><span className="r-info-label">Customer</span><span className="r-info-value">{row.customerName}<small style={{ display: "block", fontWeight: 600, color: "#777" }}>{row.customerPhone}</small></span></div>
          <div className="r-info-item"><span className="r-info-label">Vehicle</span><span className="r-info-value">{row.vehicleNumber}<small style={{ display: "block", fontWeight: 600, color: "#777" }}>{row.vehicleCategory}</small></span></div>
          <div className="r-info-item"><span className="r-info-label">Plan</span><span className="r-info-value">{row.planType === "prepaid" ? "Prepaid" : "Pay-per-wash"}</span></div>
          <div className="r-info-item"><span className="r-info-label">Valid</span><span className="r-info-value" style={{ fontSize: 15 }}>{row.startDate} to {row.expiryDate}</span></div>
          {card.effective === "active" && <div className="r-info-item"><span className="r-info-label">Progress</span><span className="r-info-value r-red">{card.paidVisits} of 5{card.plan === "prepaid" ? ` · ${card.creditsRemaining} left` : ""}</span></div>}
        </div>
        {row.historyNotes && <p className="r-muted" style={{ whiteSpace: "pre-line", marginTop: 16 }}>{row.historyNotes}</p>}
      </div>

      <section className="loyalty-detail-summary-grid">
        <div className="r-panel loyalty-detail-panel">
          <h2>Wash Progress</h2>
          {freeRewardRedeemed ? (
            <div className="loyalty-detail-field">
              <span className="loyalty-detail-label">Reward Status</span>
              <span className="loyalty-detail-status">COMPLETED</span>
            </div>
          ) : (
            <div className="loyalty-detail-field">
              <span className="loyalty-detail-label">Previous paid washes</span>
              <span className="loyalty-detail-value">{progress} / 5</span>
              <div className="loyalty-detail-progress" role="progressbar" aria-label="Paid wash reward progress" aria-valuemin={0} aria-valuemax={5} aria-valuenow={progress}>
                {Array.from({ length: 5 }, (_, index) => <span key={index} className={index < progress ? "is-complete" : ""} />)}
              </div>
              <p className="loyalty-detail-note">{progress} of 5 paid washes completed</p>
            </div>
          )}
          {row.planType === "prepaid" && <p className="loyalty-detail-muted">Reward progress and prepaid credits are separate balances.</p>}
        </div>

        <div className="r-panel loyalty-detail-panel">
          <h2>Payment Summary</h2>
          {row.planType === "prepaid" ? (
            <>
              <div className="loyalty-detail-field"><span className="loyalty-detail-label">Package amount paid</span><span className="loyalty-detail-value">Not recorded</span></div>
              <div className="loyalty-detail-field"><span className="loyalty-detail-label">Service credit value redeemed</span><span className="loyalty-detail-value">{money(serviceCreditValue)}</span></div>
            </>
          ) : (
            <>
              <div className="loyalty-detail-field"><span className="loyalty-detail-label">Amount received for paid loyalty washes</span><span className="loyalty-detail-value">{money(amountPaid + historicalPaidAmount)}</span></div>
              <div className="loyalty-detail-field"><span className="loyalty-detail-label">Paid wash progress</span><span className="loyalty-detail-value">{progress} / 5</span></div>
            </>
          )}
        </div>
      </section>

      {row.planType === "prepaid" && (
        <section className="r-panel loyalty-detail-panel">
          <h2>Prepaid Credits</h2>
          <div className="loyalty-detail-credit-grid">
            <div><span className="loyalty-detail-label">Credits purchased</span><strong>{row.prepaidCreditsRemaining + prepaidCreditsUsed}</strong></div>
            <div><span className="loyalty-detail-label">Credits used</span><strong>{prepaidCreditsUsed}</strong></div>
            <div><span className="loyalty-detail-label">Credits remaining</span><strong>{row.prepaidCreditsRemaining}</strong></div>
          </div>
        </section>
      )}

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
