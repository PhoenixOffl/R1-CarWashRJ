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
  const activePrepaid = active.filter((c) => c.plan === "prepaid");
  const activePayPerWash = active.filter((c) => c.plan === "pay_per_wash");
  const recent = await db.select({ visit: loyaltyVisits, card: loyaltyCards })
    .from(loyaltyVisits).innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyVisits.loyaltyCardId))
    .orderBy(desc(loyaltyVisits.visitDate), desc(loyaltyVisits.id)).limit(8);
  const redeemed = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(loyaltyRedemptions);
  const totalVisits = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(loyaltyVisits).where(eq(loyaltyVisits.isCancelled, false));
  const stats = [
    { label: "Total cards", value: cards.length, note: "All registered memberships", icon: "▣" },
    { label: "Active cards", value: active.length, note: "Currently active", icon: "✓", green: true },
    { label: "Total visits", value: totalVisits[0]?.n ?? 0, note: "Excludes cancelled visits", icon: "↗" },
    { label: "Rewards redeemed", value: redeemed[0]?.n ?? 0, note: "Completed reward redemptions", icon: "◇" },
  ];
  return (
    <div className="r-loyalty-dashboard">
      <style>{`
        .r-loyalty-dashboard .ld-head{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:0 0 18px}
        .r-loyalty-dashboard .ld-eyebrow{font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#b91c1c;margin-bottom:6px}
        .r-loyalty-dashboard .ld-title{font-size:clamp(24px,4vw,32px);font-weight:850;line-height:1.1;margin:0}
        .r-loyalty-dashboard .ld-sub{color:#777;margin:7px 0 0;font-size:14px}
        .r-loyalty-dashboard .ld-actions{display:flex;gap:8px;flex-wrap:wrap}
        .r-loyalty-dashboard .ld-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:16px}
        .r-loyalty-dashboard .ld-stat{border:1px solid #e8e8e8;border-radius:16px;background:#fff;padding:16px;min-width:0;box-shadow:0 3px 12px rgba(0,0,0,.025)}
        .r-loyalty-dashboard .ld-stat-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
        .r-loyalty-dashboard .ld-icon{width:34px;height:34px;border-radius:10px;background:#f5f5f5;display:grid;place-items:center;font-size:18px;font-weight:800}
        .r-loyalty-dashboard .ld-icon.green{background:#e8f6ee;color:#16834a}
        .r-loyalty-dashboard .ld-stat-value{font-size:30px;font-weight:850;line-height:1.15;margin-top:12px}
        .r-loyalty-dashboard .ld-stat-label{font-size:13px;font-weight:750}
        .r-loyalty-dashboard .ld-note{font-size:11px;color:#888;margin-top:5px}
        .r-loyalty-dashboard .ld-section{margin:0 0 16px}
        .r-loyalty-dashboard .ld-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px}
        .r-loyalty-dashboard .ld-section-head h2{font-size:19px;font-weight:850;margin:0}
        .r-loyalty-dashboard .ld-plan-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
        .r-loyalty-dashboard .ld-plan{border:1px solid #e9e9e9;border-radius:14px;padding:12px;background:#fafafa;min-width:0;height:148px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;gap:4px}
        .r-loyalty-dashboard .ld-plan-name{font-size:13px;font-weight:800;color:#666;text-transform:uppercase;letter-spacing:.7px}
        .r-loyalty-dashboard .ld-plan-count{font-size:26px;font-weight:850;margin:7px 0 2px}
        .r-loyalty-dashboard .ld-plan-foot{font-size:12px;color:#777}.r-loyalty-dashboard .ld-plan-total{width:100%;box-sizing:border-box;display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:auto;padding-top:9px;border-top:1px solid #e7e7e7;font-size:12px;color:#777}.r-loyalty-dashboard .ld-plan-total span{display:block}.r-loyalty-dashboard .ld-plan-total strong{display:block;flex:0 0 auto;font-size:13px;font-weight:850;color:#171717}
        .r-loyalty-dashboard .ld-credit{margin-top:5px;border-top:1px solid #e7e7e7;padding-top:6px;display:flex;justify-content:space-between;gap:8px;font-size:12px;color:#777}
        .r-loyalty-dashboard .ld-list{display:grid;gap:10px}
        .r-loyalty-dashboard .ld-visit{border:1px solid #e8e8e8;border-top:3px solid #c91d2b;border-radius:13px;padding:12px;background:#fff}.r-loyalty-dashboard .ld-service-box{margin-top:10px;padding:10px 11px;border-radius:9px;background:#f7f7f7}.r-loyalty-dashboard .ld-service-name{font-size:11px;color:#777;margin-top:2px}.r-loyalty-dashboard .ld-visit-footer{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;padding-top:9px;border-top:1px solid #eee;font-size:11px;color:#888}.r-loyalty-dashboard .ld-visit-footer a{color:#c91d2b;text-decoration:none;font-weight:800}
        .r-loyalty-dashboard .ld-visit-top{display:flex;justify-content:space-between;align-items:center;gap:10px}.r-loyalty-dashboard .ld-visit-identity{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0}.r-loyalty-dashboard .ld-phone{font-size:12px;color:#888;overflow-wrap:anywhere}
        .r-loyalty-dashboard .ld-cardno{font-size:16px;font-weight:850;color:#171717;text-decoration:none}
        .r-loyalty-dashboard .ld-status{font-size:10px;font-weight:850;letter-spacing:.4px;text-transform:uppercase;padding:6px 10px;border-radius:30px;background:#e8f6ee;color:#187b48}
        .r-loyalty-dashboard .ld-status.cancelled{background:#f1f1f1;color:#777}
        .r-loyalty-dashboard .ld-date{font-size:12px;color:#888;margin-top:7px}
        .r-loyalty-dashboard .ld-visit-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;border-top:1px solid #eee;margin-top:12px;padding-top:12px}
        .r-loyalty-dashboard .ld-detail-label{font-size:10px;font-weight:800;letter-spacing:.5px;color:#999;text-transform:uppercase}
        .r-loyalty-dashboard .ld-detail-value{font-size:13px;font-weight:700;margin-top:4px;overflow-wrap:anywhere}.r-loyalty-dashboard .ld-service-row{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:11px;padding-top:10px;border-top:1px solid #eee}.r-loyalty-dashboard .ld-service-row .ld-detail-label{flex:0 0 auto}.r-loyalty-dashboard .ld-service-row strong{min-width:0;flex:1;font-size:12px;text-align:right;overflow-wrap:anywhere}
        .r-loyalty-dashboard .ld-visit-footer{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px;padding-top:9px;border-top:1px solid #eee}.r-loyalty-dashboard .ld-visit-footer .ld-date{margin:0}.r-loyalty-dashboard .ld-visit-footer a{font-size:11px;font-weight:800;color:#c91d2b;text-decoration:none}.r-loyalty-dashboard .ld-empty{padding:24px;text-align:center;color:#888;background:#fafafa;border:1px dashed #ddd;border-radius:12px}
        @media(max-width:680px){.r-loyalty-dashboard .ld-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.r-loyalty-dashboard .ld-stat{padding:13px}.r-loyalty-dashboard .ld-stat-value{font-size:26px}.r-loyalty-dashboard .ld-plan-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.r-loyalty-dashboard .ld-plan{padding:11px;height:148px}.r-loyalty-dashboard .ld-plan-count{font-size:24px}.r-loyalty-dashboard .ld-credit{font-size:11px}.r-loyalty-dashboard .ld-visit-details{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}}
      `}</style>

      <header className="ld-head">
        <div>
          <div className="ld-eyebrow">R1 Membership</div>
          <h1 className="ld-title">Loyalty Overview</h1>
          <p className="ld-sub">Membership performance and recent customer activity.</p>
        </div>
      </header>

      <div className="ld-stats">
        {stats.map((stat) => <div className="ld-stat" key={stat.label}>
          <div className="ld-stat-top"><span className="ld-stat-label">{stat.label}</span><span className={`ld-icon${stat.green ? " green" : ""}`}>{stat.icon}</span></div>
          <div className="ld-stat-value">{stat.value}</div>
          <div className="ld-note">{stat.note}</div>
        </div>)}
      </div>

      <section className="r-panel ld-section">
        <div className="ld-section-head"><h2>Membership plans</h2><span className="r-muted" style={{ fontSize: 12 }}>{cards.length} total cards</span></div>
        <div className="ld-plan-grid">
          <div className="ld-plan">
            <div className="ld-plan-name">Pay Per Wash</div>
            <div className="ld-plan-count">{activePayPerWash.length}</div>
            <div className="ld-plan-total"><span>Total PPW</span><strong>{payPerWash.length}</strong></div>
          </div>
          <div className="ld-plan">
            <div className="ld-plan-name">Prepaid Package</div>
            <div className="ld-plan-count">{activePrepaid.length}</div>
            <div className="ld-plan-total"><span>Total Prepaid</span><strong>{prepaid.length}</strong></div>
          </div>
          <div className="ld-plan">
            <div className="ld-plan-name">Expired Cards</div>
            <div className="ld-plan-count">{expired.length}</div>
            <div className="ld-plan-foot">Memberships past expiry</div>
          </div>
          <div className="ld-plan">
            <div className="ld-plan-name">Completed Cards</div>
            <div className="ld-plan-count">{completed.length}</div>
            <div className="ld-plan-foot">Reward cycle completed</div>
          </div>
        </div>
      </section>

      <section className="r-panel ld-section">
        <div className="ld-section-head">
          <div><h2>Recent loyalty activity</h2><div className="r-muted" style={{ fontSize: 12, marginTop: 4 }}>Latest 8 recorded visits</div></div>
          <Link href="/loyalty/invoices" className="r-red" style={{ fontWeight: 750, textDecoration: "none" }}>View all →</Link>
        </div>
        <div className="ld-list">
          {recent.map(({ visit, card }) => <article className="ld-visit" key={visit.id}>
            <div className="ld-visit-top">
              <div className="ld-visit-identity">
                <Link className="ld-cardno" href={`/loyalty/customer/${card.cardNumber}`}>{card.cardNumber}</Link>
                <span className="ld-phone">{card.customerPhone || "—"}</span>
              </div>
              <span className={`ld-status${visit.isCancelled ? " cancelled" : ""}`}>{visit.isCancelled ? "Cancelled" : "Recorded"}</span>
            </div>
            <div className="ld-visit-details">
              <div><div className="ld-detail-label">Customer</div><div className="ld-detail-value">{card.customerName}</div></div>
              <div><div className="ld-detail-label">Vehicle Number</div><div className="ld-detail-value">{card.vehicleNumber || "—"}</div></div>
            </div>
            <div className="ld-service-row">
              <span className="ld-detail-label">Visit / Service</span>
              <strong>{visit.visitType === "free_reward" ? visit.serviceName : `${visit.visitType.replaceAll("_", " ")} · ${visit.serviceName}`}</strong>
            </div>
            <div className="ld-visit-footer">
              <span className="ld-date">{visit.visitDate}</span>
              <Link href={`/loyalty/customer/${card.cardNumber}`}>View customer →</Link>
            </div>
          </article>)}
          {recent.length === 0 && <div className="ld-empty">No loyalty visits recorded yet.</div>}
        </div>
      </section>
    </div>
  );
}
