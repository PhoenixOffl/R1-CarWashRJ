import { db } from "@/db/client";
import { requireSession } from "@/lib/auth/session";
import { dashboardStats } from "@/lib/dashboard/stats";
import RevenueAnalytics from "./RevenueAnalytics";
import DateNavigator from "./DateNavigator";
import { isoToday } from "@/lib/loyalty/queries";
import { Wallet, Clock, Droplets, CarFront, Motorcycle } from "kubai-icons-react/line";

export const dynamic = "force-dynamic";
const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const metricIconPaths: Record<string, React.ReactNode> = {
  sales: <><path d="M3 17.5 8.2 12l4 3.5L21 6.5" /><path d="M15.5 6.5H21V12" /></>,
  collected: <><path d="M7 17 17 7M8 7h9v9" /></>,
  pending: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
  washes: <path d="M12 2.8 14.7 8l5.8.8-4.2 4.1 1 5.8-5.3-2.7-5.3 2.7 1-5.8-4.2-4.1L9.3 8 12 2.8Z" />,\n  waves: <><path d="M2 8c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" /><path d="M2 16c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" /></>,
};

const kubaiMetricIcons: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number; color?: string; title?: string }>> = {
  wallet: Wallet,
  clock: Clock,
  droplet: Droplets,
  carFront: CarFront,
  motorcycle: Motorcycle,
  waves: Waves,
};

function Metric({ label, value, icon, accent = false, className = "" }: { label: string; value: string; icon: string; accent?: boolean; className?: string }) {
  const graphic = metricIconPaths[icon];
  const KubaiIcon = kubaiMetricIcons[icon];
  return <article className={`dash-metric ${className}`}><span className="dash-metric-icon" aria-hidden="true">{graphic ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">{graphic}</svg> : KubaiIcon ? <KubaiIcon size={26} strokeWidth={2} color="currentColor" title={label} /> : icon}</span><span className="dash-metric-label">{label}</span><strong className={accent ? "is-red" : ""}>{value}</strong></article>;
}

function isValidDashboardDate(value: string | undefined, today: string): value is string {
  if (!value || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) || value > today) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requireSession("admin");
  const today = isoToday();
  const params = await searchParams;
  const selectedDate = isValidDashboardDate(params.date, today) ? params.date : today;
  const [s, selectedStats] = await Promise.all([
    dashboardStats(db, today),
    selectedDate === today ? Promise.resolve(null) : dashboardStats(db, selectedDate),
  ]);
  const overview = selectedStats ?? s;
  return <main className="dashboard-page">
    <section className="dash-section today-overview-section">
      <div className="dash-section-heading"><div><span className="dash-kicker">01 / DAILY SNAPSHOT</span><h2>Daily Overview</h2><p>Today's business at a glance</p></div></div>
      <div className="dash-detail-panel today-overview-panel"><DateNavigator selectedDate={selectedDate} today={today} /><div className="dash-metrics-grid today-main-grid">
        <Metric label="Today's sales" value={inr(overview.todaySales)} icon="sales" accent />
        <Metric label="Collected" value={inr(overview.todayReceived)} icon="wallet" />
        <Metric label="Pending" value={inr(overview.todayPending)} icon="clock" />
        <Metric label="Total washes" value={String(overview.todayWashes)} icon="droplet" />
      </div>
      <div className="dash-vehicle-grid today-vehicle-grid">
        <Metric label="Cars" value={String(overview.todayCars)} icon="carFront" className="today-vehicle-metric" />
        <Metric label="Bikes" value={String(overview.todayBikes)} icon="motorcycle" className="today-vehicle-metric" />
      </div></div>
    </section>
    <RevenueAnalytics daily={s.daily} weekly={s.weekly} monthly={s.monthly} />
    <section className="dash-section">
      <div className="dash-section-heading"><div><span className="dash-kicker">03 / ALL-TIME</span><h2>Business Total Overview</h2><p>Overall performance since the beginning</p></div></div>
      <div className="dash-detail-panel business-total-panel"><div className="dash-total-hero"><span>Total Revenue</span><strong>{inr(s.totalSales)}</strong><small>Total billed sales, including historical paid washes</small></div>
      <div className="dash-total-money-grid">
        <Metric label="Amount collected" value={inr(s.totalReceived)} icon="wallet" />
        <Metric label="Pending" value={inr(s.totalPending)} icon="clock" />
      </div>
      <div className="dash-service-summary">
        <h3>Total Service Summary</h3>
        <div className="dash-vehicle-grid">
          <Metric label="Cars washed" value={String(s.totalCars)} icon="carFront" />
          <Metric label="Bikes washed" value={String(s.totalBikes)} icon="motorcycle" />
        </div>
        <Metric label="Total washes" value={String(s.totalSalesCount)} icon="waves" className="dash-total-washes" />
      </div>
      <p className="dash-footnote">Historical paid washes are included using their recorded price-list estimates. Cancelled invoices and cancelled historical washes are excluded.</p></div>
    </section>
  </main>;
}
