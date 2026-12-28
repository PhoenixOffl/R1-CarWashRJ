import { db } from "@/db/client";
import { sql } from "drizzle-orm";
import { requireSession } from "@/lib/auth/session";
import { dashboardStats } from "@/lib/dashboard/stats";
import RevenueAnalytics from "./RevenueAnalytics";
import DateNavigator from "./DateNavigator";
import { isoToday } from "@/lib/loyalty/queries";
import { Wallet, Clock, Droplets, CarFront, Motorcycle } from "kubai-icons-react/line";

export const dynamic = "force-dynamic";
const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

const metricIconPaths: Record<string, React.ReactNode> = {
  sales: <><path d="M3 17.5 8.2 12l4 3.5L21 6.5" /><path d="M15.5 6.5H21V12" /></>,
  collected: <><path d="M7 17 17 7M8 7h9v9" /></>,
  pending: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
  washes: <path d="M12 2.8 14.7 8l5.8.8-4.2 4.1 1 5.8-5.3-2.7-5.3 2.7 1-5.8-4.2-4.1L9.3 8 12 2.8Z" />,
  waves: <><path d="M2 8c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" /><path d="M2 16c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" /></>,
};
const kubaiMetricIcons: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number; color?: string; title?: string }>> = {
  wallet: Wallet, clock: Clock, droplet: Droplets, carFront: CarFront, motorcycle: Motorcycle,
};
function Metric({ label, value, icon, accent = false, comparison, className }: { label: string; value: string; icon: string; accent?: boolean; comparison?: string; className?: string }) {
  const graphic = metricIconPaths[icon];
  const KubaiIcon = kubaiMetricIcons[icon];
  return <article className={`dash-metric${className ? ` ${className}` : ""}`}><span className="dash-metric-icon" aria-hidden="true">{graphic ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">{graphic}</svg> : KubaiIcon ? <KubaiIcon size={26} strokeWidth={2} color="currentColor" title={label} /> : icon}</span><span className="dash-metric-label">{label}</span><strong className={accent ? "is-red" : ""}>{value}</strong>{comparison && <small className="dash-comparison">{comparison}</small>}</article>;
}
function isValidDashboardDate(value: string | undefined, today: string): value is string {
  if (!value || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) || value > today) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
const delta = (current: number, previous: number, suffix = "") => {
  const change = current - previous;
  if (change === 0) return "No change";
  const sign = change > 0 ? "+" : "−";
  const amount = Math.abs(change);
  const percent = previous === 0 ? null : Math.abs(change / previous * 100);
  return sign + (suffix === "₹" ? "₹" + amount.toLocaleString("en-IN", { maximumFractionDigits: 0 }) : amount.toLocaleString("en-IN")) + (percent === null ? "" : " (" + sign + percent.toFixed(1) + "%)") + (suffix && suffix !== "₹" ? " " + suffix : "");
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requireSession("admin");
  const today = isoToday();
  const params = await searchParams;
  const selectedDate = isValidDashboardDate(params.date, today) ? params.date : today;
  const previousDate = new Date(selectedDate + "T00:00:00Z");
  previousDate.setUTCDate(previousDate.getUTCDate() - 1);
  const previousIso = previousDate.toISOString().slice(0, 10);
  const [s, selectedStats, previousStats, serviceRows, loyaltyRows] = await Promise.all([
    dashboardStats(db, today),
    selectedDate === today ? Promise.resolve(null) : dashboardStats(db, selectedDate),
    dashboardStats(db, previousIso),
    db.execute(sql`
      SELECT
        CASE
          WHEN lower(ii.service_name) LIKE '%wash & wax%' THEN 'Wash & Wax'
          WHEN lower(ii.service_name) LIKE '%interior cleaning%' THEN 'Interior Cleaning'
          WHEN lower(ii.service_name) LIKE '%exterior polish%' THEN 'Exterior Polish'
          WHEN lower(ii.service_name) LIKE '%a/c duct cleaning%' OR lower(ii.service_name) LIKE '%ac duct cleaning%' THEN 'A/C Duct Cleaning'
          WHEN lower(ii.service_name) = 'wash' OR lower(ii.service_name) LIKE 'wash %' THEN 'Wash'
          ELSE NULL
        END AS service_name,
        SUM(ii.quantity)::int AS service_count,
        SUM(ii.price * ii.quantity)::float8 AS revenue
      FROM invoice_items ii
      INNER JOIN invoices i ON i.invoice_number = ii.invoice_number
      WHERE i.payment_status <> 'CANCELLED'
      GROUP BY 1
    `),
    db.execute(sql`
      SELECT
        COUNT(*) FILTER (WHERE lc.status = 'active' AND lc.start_date <= ${today} AND lc.expiry_date >= ${today}
          AND NOT EXISTS (SELECT 1 FROM loyalty_redemptions lr WHERE lr.loyalty_card_id = lc.id AND lr.redemption_type = 'free_reward'))::int AS active_cards,
        COUNT(*) FILTER (WHERE lc.plan_type = 'pay_per_wash' AND lc.status = 'active' AND lc.start_date <= ${today} AND lc.expiry_date >= ${today}
          AND NOT EXISTS (SELECT 1 FROM loyalty_redemptions lr WHERE lr.loyalty_card_id = lc.id AND lr.redemption_type = 'free_reward'))::int AS pay_per_wash,
        COUNT(*) FILTER (WHERE lc.plan_type = 'prepaid' AND lc.status = 'active' AND lc.start_date <= ${today} AND lc.expiry_date >= ${today}
          AND lc.prepaid_credits_remaining > 0)::int AS prepaid
      FROM loyalty_cards lc
    `),
  ]);
  const overview = selectedStats ?? s;
  const previous = previousStats;
  const serviceData = serviceRows as unknown as { service_name: string | null; service_count: number; revenue: number }[];
  const serviceNames = ["Wash", "Wash & Wax", "Interior Cleaning", "Exterior Polish", "A/C Duct Cleaning"];
  const serviceIcons: Record<string, string> = { "Wash": "droplet", "Wash & Wax": "sparkle", "Interior Cleaning": "sparkles", "Exterior Polish": "sun", "A/C Duct Cleaning": "wind" };
  const loyalty = (loyaltyRows as unknown as { active_cards: number; pay_per_wash: number; prepaid: number }[])[0] ?? { active_cards: 0, pay_per_wash: 0, prepaid: 0 };
  return <main className="dashboard-page">
    <section className="dash-section today-overview-section">
      <div className="dash-section-heading"><div><span className="dash-kicker">01 / DAILY SNAPSHOT</span><h2>Daily Overview</h2><p>Today's business at a glance</p></div></div>
      <div className="dash-detail-panel today-overview-panel"><DateNavigator selectedDate={selectedDate} today={today} /><div className="dash-metrics-grid today-main-grid">
        <Metric label="Today's sales" value={inr(overview.todaySales)} icon="sales" accent comparison={delta(overview.todaySales, previous.todaySales, "₹")} />
        <Metric label="Collected" value={inr(overview.todayReceived)} icon="wallet" comparison={delta(overview.todayReceived, previous.todayReceived, "₹")} />
        <Metric label="Pending" value={inr(overview.todayPending)} icon="clock" comparison={delta(overview.todayPending, previous.todayPending, "₹")} />
        <Metric label="Total washes" value={String(overview.todayWashes)} icon="droplet" comparison={delta(overview.todayWashes, previous.todayWashes, "washes")} />
      </div>
      <div className="dash-vehicle-grid today-vehicle-grid">
        <Metric label="Cars" value={String(overview.todayCars)} icon="carFront" comparison={delta(overview.todayCars, previous.todayCars, "cars")} />
        <Metric label="Bikes & Scooties" value={String(overview.todayBikes)} icon="motorcycle" comparison={delta(overview.todayBikes, previous.todayBikes, "vehicles")} />
      </div></div>
    </section>

    <section className="dash-section desktop-dashboard-section service-breakdown-section">
      <div className="dash-section-heading"><div><span className="dash-kicker">02 / SERVICE MIX</span><h2>Service Breakdown</h2><p>Completed invoice line items and their billed value</p></div></div>
      <div className="service-breakdown-grid">
        {serviceNames.map(name => {
          const item = serviceData.find(row => row.service_name === name);
          return <article className="service-breakdown-card" key={name}>
            <span className="service-breakdown-icon" aria-hidden="true">{serviceIcons[name] === "droplet" ? "◉" : serviceIcons[name] === "sparkle" ? "✦" : serviceIcons[name] === "sparkles" ? "✧" : serviceIcons[name] === "sun" ? "☼" : "≋"}</span>
            <div><h3>{name}</h3><strong>{item?.service_count ?? 0}</strong><span>Services</span></div>
            <b>{inr(item?.revenue ?? 0)}</b>
          </article>;
        })}
      </div>
      <p className="dash-footnote">Service revenue is calculated from invoice line-item prices and quantities; cancelled invoices are excluded.</p>
    </section>

    <RevenueAnalytics daily={s.daily} weekly={s.weekly} monthly={s.monthly} />

    <section className="dash-section">
      <div className="dash-section-heading"><div><span className="dash-kicker">04 / ALL-TIME</span><h2>Business Total Overview</h2><p>Overall performance since the beginning</p></div></div>
      <div className="dash-detail-panel business-total-panel"><div className="dash-total-hero"><span>Total Revenue</span><strong>{inr(s.totalSales)}</strong><small>Total billed sales, including historical paid washes</small></div>
      <div className="dash-total-money-grid">
        <Metric label="Amount collected" value={inr(s.totalReceived)} icon="wallet" />
        <Metric label="Pending" value={inr(s.totalPending)} icon="clock" />
      </div>
      <div className="dash-service-summary"><h3>Total Service Summary</h3><div className="dash-vehicle-grid">
        <Metric label="Cars washed" value={String(s.totalCars)} icon="carFront" />
        <Metric label="Bikes & Scooties washed" value={String(s.totalBikes)} icon="motorcycle" />
      </div><Metric label="Total washes" value={String(s.totalSalesCount)} icon="waves" className="dash-total-washes" /></div>
      <p className="dash-footnote">Historical paid washes are included using their recorded price-list estimates. Cancelled invoices and cancelled historical washes are excluded.</p></div>
    </section>

    <section className="dash-section desktop-dashboard-section loyalty-summary-section">
      <div className="dash-section-heading"><div><span className="dash-kicker">05 / CUSTOMER RETENTION</span><h2>Loyalty Summary</h2><p>Current active loyalty memberships</p></div></div>
      <div className="loyalty-summary-grid">
        <Metric label="Active Cards" value={String(loyalty.active_cards)} icon="card" accent />
        <Metric label="Pay per Wash" value={String(loyalty.pay_per_wash)} icon="wallet" />
        <Metric label="Prepaid" value={String(loyalty.prepaid)} icon="droplet" />
      </div>
    </section>
  </main>;
}
