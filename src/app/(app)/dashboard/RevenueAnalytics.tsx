"use client";
import { useMemo, useState } from "react";
type Point = { label: string; amount: number };
type Props = { daily: Point[]; weekly: Point[]; monthly: Point[] };
const money = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function RevenueAnalytics({ daily, weekly, monthly }: Props) {
  const [period, setPeriod] = useState<"Daily" | "Weekly" | "Monthly">("Daily");
  const points = period === "Daily" ? daily : period === "Weekly" ? weekly : monthly;
  const total = useMemo(() => points.reduce((sum, point) => sum + point.amount, 0), [points]);
  const max = Math.max(1, ...points.map(point => point.amount));
  const windowLabel = period === "Daily" ? "Last 7 days" : period === "Weekly" ? "Last 7 weeks" : "Last 6 months";
  const chartCaption = period === "Daily" ? "Revenue by day" : period === "Weekly" ? "Revenue by week" : "Revenue by month";
  return (
    <section className="dash-section revenue-section">
      <div className="dash-section-heading">
        <div><span className="dash-kicker">02 / PERFORMANCE</span><h2>Business Analytics</h2><p>Revenue trends across different periods</p></div>
      </div>
      <div className="dash-detail-panel revenue-panel">
        <div className="revenue-top">
          <div><span className="dash-muted">{windowLabel} · Total revenue</span><strong>{money(total)}</strong></div>
          <div className="revenue-tabs" role="group" aria-label="Revenue period">
            {(["Daily", "Weekly", "Monthly"] as const).map(option => (
              <button key={option} type="button" className={period === option ? "active" : ""} aria-pressed={period === option} onClick={() => setPeriod(option)}>{option}</button>
            ))}
          </div>
        </div>
        <div className="revenue-chart-heading">{chartCaption}</div>
        {points.length > 0 ? (
          <div className="revenue-chart" aria-label={chartCaption}>
            {points.map(point => (
              <div className="revenue-bar-wrap" key={point.label}>
                <div className="revenue-bar-track"><div className="revenue-bar" style={{ height: Math.max(3, point.amount / max * 100) + "%" }} title={money(point.amount)} /></div>
                <span>{point.label}</span>
              </div>
            ))}
          </div>
        ) : <p className="dash-empty">No revenue recorded for this period.</p>}
      </div>
    </section>
  );
}
