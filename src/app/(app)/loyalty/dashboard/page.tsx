import { desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db/client";
import { loyaltyCards, loyaltyRedemptions, loyaltyVisits } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { loadCards } from "@/lib/loyalty/queries";

export const dynamic = "force-dynamic";

export default async function LoyaltyDashboard() {
  await requireSession();
  const cards = await loadCards(db, [...new Set((await db.select({ phone: loyaltyCards.customerPhone }).from(loyaltyCards)).map((r) => r.phone))]);
  const active = cards.filter((c) => c.effective === "active");
  const expired = cards.filter((c) => c.effective === "expired");
  const completed = cards.filter((c) => c.effective === "completed");
  const prepaid = cards.filter((c) => c.plan === "prepaid");
  const payPerWash = cards.filter((c) => c.plan === "pay_per_wash");
  const recent = await db.select({ visit: loyaltyVisits, card: loyaltyCards })
    .from(loyaltyVisits).innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyVisits.loyaltyCardId))
    .orderBy(desc(loyaltyVisits.visitDate), desc(loyaltyVisits.id)).limit(10);
  const redeemed = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(loyaltyRedemptions);
  const totalVisits = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(loyaltyVisits).where(eq(loyaltyVisits.isCancelled, false));
  const stats = [
    ["Total cards", cards.length], ["Active cards", active.length], ["Expired cards", expired.length],
    ["Completed cards", completed.length], ["Total visits", totalVisits[0]?.n ?? 0], ["Rewards redeemed", redeemed[0]?.n ?? 0],
  ];
  return (
    <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
        <Link href="/loyalty/customer" className="r-btn">Cardholders</Link>
        <Link href="/loyalty/invoices" className="r-btn">Visit history</Link>
        <Link href="/loyalty/register" className="r-btn r-btn-red">+ Register card</Link>
      </div>
      <div className="r-grid2" style={{ marginBottom: 20 }}>
        {stats.map(([label, value]) => <div className="r-panel" key={label} style={{ margin: 0 }}>
          <div className="r-muted" style={{ fontSize: 13 }}>{label}</div>
          <div className="r-red" style={{ fontSize: 28, fontWeight: 800 }}>{value}</div>
        </div>)}
      </div>
      <section className="r-panel">
        <h2>Plan breakdown</h2>
        <div className="r-info">
          <div className="r-info-item"><span className="r-info-label">Pay-per-wash</span><span className="r-info-value">{payPerWash.length} cards</span></div>
          <div className="r-info-item"><span className="r-info-label">Prepaid</span><span className="r-info-value">{prepaid.length} cards</span></div>
          <div className="r-info-item"><span className="r-info-label">Prepaid credits remaining</span><span className="r-info-value">{prepaid.reduce((n, c) => n + c.creditsRemaining, 0)}</span></div>
        </div>
      </section>
      <section className="r-panel">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <h2>Recent visits</h2><Link href="/loyalty/invoices">View all →</Link>
        </div>
        <div className="r-table-wrap"><table className="r-table">
          <thead><tr><th>Date</th><th>Card</th><th>Customer</th><th>Vehicle</th><th>Visit</th><th>Service</th></tr></thead>
          <tbody>{recent.map(({ visit, card }) => <tr key={visit.id} style={visit.isCancelled ? { opacity: .5 } : undefined}>
            <td data-label="Date">{visit.visitDate}</td>
            <td data-label="Card"><Link href={`/loyalty/customer/${card.cardNumber}`}>{card.cardNumber}</Link></td>
            <td data-label="Customer">{card.customerName}</td><td data-label="Vehicle">{card.vehicleNumber}</td>
            <td data-label="Visit">{visit.isCancelled ? "Cancelled" : visit.visitType.replaceAll("_", " ")}</td>
            <td data-label="Service">{visit.serviceName}</td>
          </tr>)}
          {recent.length === 0 && <tr className="r-empty"><td colSpan={6}>No loyalty visits recorded yet.</td></tr>}</tbody>
        </table></div>
      </section>
    </>
  );
}
