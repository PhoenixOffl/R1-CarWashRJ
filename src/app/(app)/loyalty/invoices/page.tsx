import { and, desc, eq, ilike, or } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db/client";
import { loyaltyCards, loyaltyRedemptions, loyaltyVisits } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function LoyaltyInvoices({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSession();
  const q = ((await searchParams).q ?? "").trim();
  const like = `%${q.replace(/[%_\\\\]/g, "\\\\$&")}%`;
  const visits = await db.select({ visit: loyaltyVisits, card: loyaltyCards })
    .from(loyaltyVisits).innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyVisits.loyaltyCardId))
    .where(q ? or(ilike(loyaltyCards.cardNumber, like), ilike(loyaltyCards.customerName, like), ilike(loyaltyCards.customerPhone, like),
      ilike(loyaltyCards.vehicleNumber, like), ilike(loyaltyVisits.invoiceNumber, like), ilike(loyaltyVisits.historicalReference, like)) : undefined)
    .orderBy(desc(loyaltyVisits.visitDate), desc(loyaltyVisits.id)).limit(500);
  const redemptions = await db.select({ redemption: loyaltyRedemptions, card: loyaltyCards })
    .from(loyaltyRedemptions).innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyRedemptions.loyaltyCardId))
    .orderBy(desc(loyaltyRedemptions.redemptionDate), desc(loyaltyRedemptions.id)).limit(500);
  const redeemedInvoices = new Set(redemptions.map((r) => r.redemption.invoiceNumber));
  return (
    <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
        <Link href="/loyalty/dashboard" className="r-btn">Dashboard</Link><Link href="/loyalty" className="r-btn">Cardholders</Link>
      </div>
      <form style={{ display: "flex", gap: 8, marginBottom: 18 }}>
        <input name="q" defaultValue={q} placeholder="Search card, customer, phone, vehicle or reference..." className="r-input" />
        <button className="r-btn">Search</button>
      </form>
      <div className="r-table-wrap"><table className="r-table">
        <thead><tr><th>Date</th><th>Card</th><th>Customer</th><th>Vehicle</th><th>Visit type</th><th>Service</th><th>Invoice / Reference</th><th>Amount</th></tr></thead>
        <tbody>{visits.map(({ visit, card }) => {
          const cancelled = visit.isCancelled;
          const redemption = visit.invoiceNumber ? redemptions.find((r) => r.redemption.invoiceNumber === visit.invoiceNumber) : undefined;
          return <tr key={visit.id} style={cancelled ? { opacity: .5, textDecoration: "line-through" } : undefined}>
            <td data-label="Date">{visit.visitDate}</td><td data-label="Card"><Link href={`/loyalty/${card.cardNumber}`}>{card.cardNumber}</Link></td>
            <td data-label="Customer">{card.customerName}</td><td data-label="Vehicle">{visit.vehicleNumber ?? card.vehicleNumber}</td>
            <td data-label="Visit type">{cancelled ? "Cancelled" : visit.visitType.replaceAll("_", " ")}</td>
            <td data-label="Service">{visit.serviceName}</td><td data-label="Invoice / Reference">{visit.invoiceNumber ?? visit.historicalReference ?? "—"}</td>
            <td data-label="Amount">{visit.historicalAmount != null ? `₹${visit.historicalAmount.toFixed(2)}` : redemption ? redemption.redemption.redemptionType === "free_reward" ? "Free reward" : "Prepaid" : "—"}</td>
          </tr>;
        })}
        {visits.length === 0 && <tr className="r-empty"><td colSpan={8}>No loyalty visits found.</td></tr>}</tbody>
      </table></div>
    </>
  );
}
