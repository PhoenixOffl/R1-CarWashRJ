import { desc, ilike, or } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db/client";
import { loyaltyCards } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { loadCards, showsIndicator } from "@/lib/loyalty/queries";

export const dynamic = "force-dynamic";
const label = { active: "Active", completed: "Completed", expired: "Expired", inactive: "Inactive" } as const;

export default async function LoyaltyPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSession();
  const q = ((await searchParams).q ?? "").trim();
  const like = `%${q.replace(/[%_\\\\]/g, "\\\\$&")}%`;
  const rows = await db.select({
    phone: loyaltyCards.customerPhone,
    id: loyaltyCards.id,
    name: loyaltyCards.customerName,
  }).from(loyaltyCards)
    .where(q ? or(ilike(loyaltyCards.cardNumber, like), ilike(loyaltyCards.customerName, like), ilike(loyaltyCards.customerPhone, like), ilike(loyaltyCards.vehicleNumber, like), ilike(loyaltyCards.vehicleCategory, like), ilike(loyaltyCards.planType, like), ilike(loyaltyCards.status, like)) : undefined)
    .orderBy(desc(loyaltyCards.customerName), desc(loyaltyCards.id)).limit(300);
  const ids = new Set(rows.map((r) => r.id));
  const cards = (await loadCards(db, [...new Set(rows.map((r) => r.phone))]))
    .filter((c) => ids.has(c.id)).sort((a, b) => a.id - b.id).reverse();
  const names = new Map(rows.map((r) => [r.id, r.name]));

  return (
    <section className="loyalty-customers-page">
      <div className="loyalty-customer-toolbar">
        <form className="loyalty-customer-search" action="/loyalty/customer" method="get">
          <input name="q" defaultValue={q} placeholder="Search card, name, phone or vehicle..." className="r-input" aria-label="Search loyalty customers" />
          <button className="r-btn" type="submit">Search</button>
          {q && <Link href="/loyalty/customer" className="r-btn r-btn-ghost">Clear</Link>}
        </form>
        <Link href="/loyalty/register" className="r-btn r-btn-red loyalty-customer-register">+ Register card</Link>
      </div>

      <div className="loyalty-customer-grid">
        {cards.map((c) => (
          <Link className="loyalty-customer-card" href={`/loyalty/customer/${encodeURIComponent(c.cardNumber)}`} key={c.id}>
            <div className="customer-card-top">
              <div className="customer-card-identity">
                <h3>{names.get(c.id) ?? "Customer"}</h3>
                <span>{c.customerPhone}</span>
              </div>
              <div className="customer-card-badges">
                <span className="customer-card-number">{c.cardNumber}</span>
                {showsIndicator(c) && <span className="lc-badge" title="Active loyalty card">LC</span>}
                {c.rewardTaken && <span className="customer-reward-badge">Reward completed</span>}
              </div>
            </div>

            <div className="customer-card-main">
              <div><span>Vehicle</span><strong>{c.vehicleNumber || "—"}</strong></div>
              <div><span>Category</span><strong>{c.vehicleCategory || "—"}</strong></div>
              <div><span>Plan</span><strong>{c.plan === "prepaid" ? "Prepaid" : "Pay-per-wash"}</strong></div>
              <div><span>Status</span><strong className={`customer-status customer-status-${c.effective}`}>{label[c.effective]}</strong></div>
              <div><span>{c.plan === "prepaid" ? "Prepaid credits" : "Paid washes"}</span><strong>{c.plan === "prepaid" ? `${c.creditsRemaining} remaining` : `${Math.min(c.paidVisits, 5)} / 5`}</strong></div>
              {c.plan === "pay_per_wash" && <div><span>Reward</span><strong>{c.rewardTaken ? "Redeemed" : c.paidVisits >= 5 ? "Ready to redeem" : `${Math.max(5 - c.paidVisits, 0)} washes to go`}</strong></div>}
              <div><span>Started</span><strong>{c.startDate || "—"}</strong></div>
            </div>

            <div className="customer-card-footer">
              <span>Expires {c.expiryDate || "Not set"}</span>
              <span className="customer-card-arrow">View customer →</span>
            </div>
          </Link>
        ))}
        {cards.length === 0 && <div className="loyalty-customer-empty">No loyalty customers found.</div>}
      </div>
    </section>
  );
}
