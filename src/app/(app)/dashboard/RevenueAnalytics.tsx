"use client";
import { useEffect, useMemo, useRef, useState } from "react";
type Point = { label: string; amount: number };
type Props = { daily: Point[]; weekly: Point[]; monthly: Point[] };
type Period = "Daily" | "Weekly" | "Monthly";
const money = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function RevenueAnalytics({ daily, weekly, monthly }: Props) {
  const [period, setPeriod] = useState<Period>("Daily");
  const [selected, setSelected] = useState<{ period: Period; label: string; amount: number } | null>(null);
  const dailyScrollRef = useRef<HTMLDivElement>(null);
  const points = period === "Daily" ? daily : period === "Weekly" ? weekly : monthly;
  const total = useMemo(() => points.reduce((sum, point) => sum + point.amount, 0), [points]);
  const max = Math.max(1, ...points.map(point => point.amount));
  const windowLabel = period === "Daily" ? "Last 30 days" : period === "Weekly" ? "Current month · Monday–Sunday" : "Last 6 months";
  const chartCaption = period === "Daily" ? "Revenue by day" : period === "Weekly" ? "Revenue by week" : "Revenue by month";
  const activeSelection = selected?.period === period ? selected : null;
  const displayAmount = activeSelection?.amount ?? total;
  const displayLabel = activeSelection
    ? `Selected ${period.toLowerCase()} · ${activeSelection.label}`
    : `${windowLabel} · Total revenue`;
  useEffect(() => {
    if (period === "Daily" && dailyScrollRef.current) {
      dailyScrollRef.current.scrollLeft = dailyScrollRef.current.scrollWidth;
    }
  }, [period, daily.length]);
  const choosePeriod = (option: Period) => {
    setPeriod(option);
    setSelected(null);
  };
  return (
    <section className="dash-section revenue-section">
      <div className="dash-section-heading">
        <div><span className="dash-kicker">02 / PERFORMANCE</span><h2>Business Analytics</h2><p>Revenue trends across different periods</p></div>
      </div>
      <div className="dash-detail-panel revenue-panel">
        <div className="revenue-top">
          <div className="revenue-total-display" aria-live="polite">
            <span className="dash-muted">{displayLabel}</span>
            <strong>{money(displayAmount)}</strong>
            {activeSelection && <button type="button" className="revenue-reset" onClick={() => setSelected(null)}>Show total</button>}
          </div>
          <div className="revenue-tabs" role="group" aria-label="Revenue period">
            {(["Daily", "Weekly", "Monthly"] as const).map(option => (
              <button key={option} type="button" className={period === option ? "active" : ""} aria-pressed={period === option} onClick={() => choosePeriod(option)}>{option}</button>
            ))}
          </div>
        </div>
        <div className="revenue-chart-heading">{chartCaption}</div>
        {points.length > 0 ? (
          period === "Daily" ? (
            <div className="revenue-chart-scroll" ref={dailyScrollRef} aria-label="Daily revenue chart. Scroll horizontally to view the last 30 days.">
              <div className="revenue-chart revenue-chart-daily" style={{ gridTemplateColumns: `repeat(${points.length}, 52px)`, width: `${points.length * 52}px` }}>
                {points.map(point => {
                  const isSelected = activeSelection?.label === point.label;
                  return (
                    <button
                      className={`revenue-bar-wrap${isSelected ? " selected" : ""}${point.amount === 0 ? " is-zero" : ""}`}
                      key={point.label}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`${point.label}: ${money(point.amount)}. ${isSelected ? "Selected." : "Select revenue."}`}
                      onClick={() => setSelected(isSelected ? null : { period, label: point.label, amount: point.amount })}
                    >
                      <span className="revenue-bar-track">
                        <span className={`revenue-bar${point.amount === 0 ? " revenue-bar-zero" : ""}`} style={{ height: point.amount === 0 ? "5px" : Math.max(3, point.amount / max * 100) + "%" }} />
                      </span>
                      <span className="revenue-bar-label">{point.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className={`revenue-chart revenue-chart-${period.toLowerCase()}`} aria-label={chartCaption} style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
              {points.map(point => {
                const isSelected = activeSelection?.label === point.label;
                return (
                  <button
                    className={`revenue-bar-wrap${isSelected ? " selected" : ""}${point.amount === 0 ? " is-zero" : ""}`}
                    key={point.label}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`${point.label}: ${money(point.amount)}. ${isSelected ? "Selected." : "Select revenue."}`}
                    onClick={() => setSelected(isSelected ? null : { period, label: point.label, amount: point.amount })}
                  >
                    <span className="revenue-bar-track">
                      <span className={`revenue-bar${point.amount === 0 ? " revenue-bar-zero" : ""}`} style={{ height: point.amount === 0 ? "5px" : Math.max(3, point.amount / max * 100) + "%" }} />
                    </span>
                    <span className="revenue-bar-label">{point.label}</span>
                  </button>
                );
              })}
            </div>
          )
        ) : <p className="dash-empty">No revenue recorded for this period.</p>}
      </div>
    </section>
  );
}
