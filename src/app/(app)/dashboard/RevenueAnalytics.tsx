"use client";
import { useMemo, useState } from "react";
type Point = { label: string; amount: number };
type Props = { daily: Point[]; weekly: Point[]; monthly: Point[] };
const money = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
export default function RevenueAnalytics({ daily, weekly, monthly }: Props) {
 const [period,setPeriod]=useState<"Daily"|"Weekly"|"Monthly">("Daily");
 const points=period==="Daily"?daily:period==="Weekly"?weekly:monthly;
 const total=useMemo(()=>points.reduce((sum,p)=>sum+p.amount,0),[points]);
 const max=Math.max(1,...points.map(p=>p.amount));
 return <section className="dash-section revenue-section">
  <div className="dash-section-heading"><div><span className="dash-kicker">02 / PERFORMANCE</span><h2>Business Analytics</h2><p>Revenue trends across different periods</p></div></div>
  <div className="revenue-panel"><div className="revenue-top"><div><span className="dash-muted">{period} revenue</span><strong>{money(total)}</strong></div>
   <div className="revenue-tabs" role="group" aria-label="Revenue period">{(["Daily","Weekly","Monthly"] as const).map(p=><button key={p} type="button" className={period===p?"active":""} onClick={()=>setPeriod(p)}>{p}</button>)}</div>
  </div><div className="revenue-chart" aria-label={period+" revenue chart"}>{points.map(p=><div className="revenue-bar-wrap" key={p.label}><div className="revenue-bar-track"><div className="revenue-bar" style={{height:Math.max(3,p.amount/max*100)+"%"}} title={money(p.amount)}/></div><span>{p.label}</span></div>)}</div>
  {points.length===0&&<p className="dash-empty">No revenue recorded for this period.</p>}</div>
 </section>;
}