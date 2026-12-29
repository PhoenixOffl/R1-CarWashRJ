import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";

export interface DashboardStats {
  totalInvoices: number; totalSalesCount: number; totalSales: number; totalReceived: number; totalPending: number;
  todaySales: number; todayReceived: number; todayPending: number; todayWashes: number; todayCars: number; todayBikes: number;
  totalCars: number; totalBikes: number;
  weeklySales: number; weeklySalesCount: number; monthlySales: number; monthlySalesCount: number;
  daily: { label: string; fullLabel: string; amount: number }[];
  weekly: { label: string; fullLabel: string; amount: number }[];
  monthly: { label: string; fullLabel: string; amount: number }[];
}

const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Monday of the week containing the ISO date. */
export const weekStart = (iso: string) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const monthStart = (iso: string) => iso.slice(0, 8) + "01";

export async function dashboardStats(db: Db, today: string): Promise<DashboardStats> {
  const ws = weekStart(today), ms = monthStart(today);
  const base = await db.execute(sql`
    WITH i AS (SELECT * FROM invoices WHERE payment_status <> 'CANCELLED'),
         h AS (SELECT * FROM loyalty_visits WHERE visit_type = 'historical_paid' AND NOT is_cancelled),
         all_washes AS (
           SELECT invoice_date AS d, vehicle_category AS category, grand_total AS amount, payment_received AS received, balance_due AS pending FROM i
           UNION ALL
           SELECT visit_date AS d, COALESCE(vehicle_category, '') AS category, historical_amount AS amount, historical_amount AS received, 0::float8 AS pending FROM h
         )
    SELECT
      (SELECT count(*) FROM invoices)::int AS total_invoices,
      (SELECT count(*) FROM all_washes)::int AS total_washes,
      COALESCE((SELECT sum(amount) FROM all_washes),0)::float8 AS total_sales,
      COALESCE((SELECT sum(received) FROM all_washes),0)::float8 AS total_received,
      COALESCE((SELECT sum(pending) FROM all_washes),0)::float8 AS total_pending,
      (SELECT count(*) FROM all_washes WHERE d = ${today})::int AS today_washes,
      COALESCE((SELECT sum(amount) FROM all_washes WHERE d = ${today}),0)::float8 AS today_sales,
      COALESCE((SELECT sum(received) FROM all_washes WHERE d = ${today}),0)::float8 AS today_received,
      COALESCE((SELECT sum(pending) FROM all_washes WHERE d = ${today}),0)::float8 AS today_pending,
      (SELECT count(*) FROM all_washes WHERE d = ${today} AND upper(trim(category)) IN ('BIKE','SCOOTY'))::int AS today_bikes,
      (SELECT count(*) FROM all_washes WHERE d = ${today} AND upper(trim(category)) NOT IN ('BIKE','SCOOTY'))::int AS today_cars,
      (SELECT count(*) FROM all_washes WHERE category = 'Bike')::int AS total_bikes,
      (SELECT count(*) FROM all_washes WHERE category <> 'Bike')::int AS total_cars,
      COALESCE((SELECT sum(amount) FROM all_washes WHERE d >= ${ws} AND d < ${addDays(ws,7)}),0)::float8 AS weekly_sales,
      (SELECT count(*) FROM all_washes WHERE d >= ${ws} AND d < ${addDays(ws,7)})::int AS weekly_sales_count,
      COALESCE((SELECT sum(amount) FROM all_washes WHERE d >= ${ms} AND d <= ${today}),0)::float8 AS monthly_sales,
      (SELECT count(*) FROM all_washes WHERE d >= ${ms} AND d <= ${today})::int AS monthly_sales_count
  `) as unknown as Record<string, number>[];
  const r = base[0];

  // Keep the full business timeline visible even when a period has no revenue.
  const historyStart = "2026-02-01";
  const historyWeekStart = weekStart(historyStart);
  // Monthly view intentionally shows the full Jan–Dec 2026 calendar year.
  const historyMonthStart = "2026-01-01";

  const dailyRows = await db.execute(sql`
    WITH days AS (SELECT generate_series(${historyStart}::date, ${today}::date, interval '1 day')::date AS d),
    totals AS (
      SELECT invoice_date::date AS d, sum(grand_total)::float8 AS amount
      FROM invoices
      WHERE payment_status <> 'CANCELLED' AND invoice_date::date >= ${historyStart}::date AND invoice_date::date <= ${today}::date
      GROUP BY 1
      UNION ALL
      SELECT visit_date::date AS d, sum(historical_amount)::float8 AS amount
      FROM loyalty_visits
      WHERE visit_type='historical_paid' AND NOT is_cancelled AND visit_date::date >= ${historyStart}::date AND visit_date::date <= ${today}::date
      GROUP BY 1
    )
    SELECT to_char(days.d,'DD Mon') AS label, to_char(days.d,'DD Mon YYYY') AS full_label, COALESCE(sum(totals.amount),0)::float8 AS amount
    FROM days LEFT JOIN totals USING(d)
    GROUP BY days.d
    ORDER BY days.d
  `) as unknown as {label:string;full_label:string;amount:number}[];
  const weeklyRows = await db.execute(sql`
    WITH weeks AS (
      SELECT generate_series(${historyWeekStart}::date, ${weekStart(today)}::date, interval '1 week')::date AS d
    ),
    totals AS (
      SELECT date_trunc('week',invoice_date::date)::date AS d, sum(grand_total)::float8 AS amount
      FROM invoices
      WHERE payment_status <> 'CANCELLED' AND invoice_date::date >= ${historyWeekStart}::date AND invoice_date::date <= ${today}::date
      GROUP BY 1
      UNION ALL
      SELECT date_trunc('week',visit_date::date)::date AS d, sum(historical_amount)::float8 AS amount
      FROM loyalty_visits
      WHERE visit_type='historical_paid' AND NOT is_cancelled AND visit_date::date >= ${historyWeekStart}::date AND visit_date::date <= ${today}::date
      GROUP BY 1
    )
    SELECT to_char(weeks.d,'DD Mon') || '–' || to_char(weeks.d + interval '6 days','DD Mon') AS label,
      to_char(weeks.d,'DD Mon YYYY') || '–' || to_char(weeks.d + interval '6 days','DD Mon YYYY') AS full_label,
      COALESCE(sum(totals.amount),0)::float8 AS amount
    FROM weeks LEFT JOIN totals USING(d)
    GROUP BY weeks.d ORDER BY weeks.d
  `) as unknown as {label:string;full_label:string;amount:number}[];
  const monthlyRows = await db.execute(sql`
    WITH months AS (SELECT generate_series(${historyMonthStart}::date, date_trunc('month',${today}::date), interval '1 month')::date AS d),
    totals AS (
      SELECT date_trunc('month',invoice_date::date)::date AS d, sum(grand_total)::float8 AS amount FROM invoices WHERE payment_status <> 'CANCELLED' AND invoice_date::date >= ${historyMonthStart}::date AND invoice_date::date <= ${today}::date GROUP BY 1
      UNION ALL
      SELECT date_trunc('month',visit_date::date)::date AS d, sum(historical_amount)::float8 AS amount FROM loyalty_visits WHERE visit_type='historical_paid' AND NOT is_cancelled AND visit_date::date >= ${historyMonthStart}::date AND visit_date::date <= ${today}::date GROUP BY 1
    )
    SELECT to_char(months.d,'Mon') AS label, to_char(months.d,'Mon YYYY') AS full_label, COALESCE(sum(totals.amount),0)::float8 AS amount FROM months LEFT JOIN totals USING(d) GROUP BY months.d ORDER BY months.d
  `) as unknown as {label:string;full_label:string;amount:number}[];

  return {
    totalInvoices:r.total_invoices, totalSalesCount:r.total_washes, totalSales:r.total_sales, totalReceived:r.total_received, totalPending:r.total_pending,
    todaySales:r.today_sales, todayReceived:r.today_received, todayPending:r.today_pending, todayWashes:r.today_washes, todayCars:r.today_cars, todayBikes:r.today_bikes,
    totalCars:r.total_cars, totalBikes:r.total_bikes, weeklySales:r.weekly_sales, weeklySalesCount:r.weekly_sales_count,
    monthlySales:r.monthly_sales, monthlySalesCount:r.monthly_sales_count, daily:dailyRows.map(({label,full_label,amount}) => ({label,fullLabel:full_label,amount})), weekly:weeklyRows.map(({label,full_label,amount}) => ({label,fullLabel:full_label,amount})), monthly:monthlyRows.map(({label,full_label,amount}) => ({label,fullLabel:full_label,amount})),
  };
}
