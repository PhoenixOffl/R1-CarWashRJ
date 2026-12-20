import { db } from "@/db/client";
import { requireSession } from "@/lib/auth/session";
import { dashboardStats } from "@/lib/dashboard/stats";
import RevenueAnalytics from "./RevenueAnalytics";
import { isoToday } from "@/lib/loyalty/queries";

export const dynamic = "force-dynamic";
const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Metric({ label, value, icon, accent = false, className = "" }: { label: string; value: string; icon: string; accent?: boolean; className?: string }) {
  return <article className={`dash-metric ${className}`}><span className="dash-metric-icon" aria-hidden="true">{icon}</span><span className="dash-metric-label">{label}</span><strong className={accent ? "is-red" : ""}>{value}</strong></article>;
}

export default async function DashboardPage() {
  await requireSession("admin");
  const s = await dashboardStats(db, isoToday());
  return <main className="dashboard-page">
    <section className="dash-section today-overview-section">
      <div className="dash-section-heading"><div><span className="dash-kicker">01 / DAILY SNAPSHOT</span><h2>Today Overview</h2><p>Today's business at a glance</p></div></div>
      <div className="dash-detail-panel today-overview-panel"><div className="dash-metrics-grid today-main-grid">
        <Metric label="Today's sales" value={inr(s.todaySales)} icon="₹" accent />
        <Metric label="Collected" value={inr(s.todayReceived)} icon="↗" />
        <Metric label="Pending" value={inr(s.todayPending)} icon="◷" />
        <Metric label="Total washes" value={String(s.todayWashes)} icon="✦" />
      </div>
      <div className="dash-vehicle-grid today-vehicle-grid">
        <Metric label="Cars" value={String(s.todayCars)} icon="🚗" className="today-vehicle-metric" />
        <Metric label="Bikes" value={String(s.todayBikes)} icon="🏍" className="today-vehicle-metric" />
      </div></div>
    </section>
    <RevenueAnalytics daily={s.daily} weekly={s.weekly} monthly={s.monthly} />
    <section className="dash-section">
      <div className="dash-section-heading"><div><span className="dash-kicker">03 / ALL-TIME</span><h2>Business Total Overview</h2><p>Overall performance since the beginning</p></div></div>
      <div className="dash-detail-panel"><div className="dash-total-hero"><span>Total Revenue</span><strong>{inr(s.totalSales)}</strong><small>Total billed sales, including historical paid washes</small></div>
      <div className="dash-total-money-grid">
        <Metric label="Amount collected" value={inr(s.totalReceived)} icon="↗" />
        <Metric label="Outstanding" value={inr(s.totalPending)} icon="◷" />
      </div>
      <div className="dash-service-summary">
        <h3>Total Service Summary</h3>
        <div className="dash-vehicle-grid">
          <Metric label="Cars washed" value={String(s.totalCars)} icon="🚗" />
          <Metric label="Bikes washed" value={String(s.totalBikes)} icon="🏍" />
        </div>
        <div className="dash-total-washes"><span>Total washes</span><strong>{String(s.totalSalesCount)}</strong></div>
      </div>
      <p className="dash-footnote">Historical paid washes are included using their recorded price-list estimates. Cancelled invoices and cancelled historical washes are excluded.</p></div>
    </section>
  </main>;
}
