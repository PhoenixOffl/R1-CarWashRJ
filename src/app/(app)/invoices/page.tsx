import { and, count, desc, eq, ilike, isNull, or } from "drizzle-orm";
import Link from "next/link";
import { Invoice, ContactRound, CalendarDays, CarFront, ArrowUpRight } from "kubai-icons-react/line";
import { MdLocalCarWash } from "react-icons/md";
import { db } from "@/db/client";
import { customers, invoices, loyaltyCards, loyaltyVisits } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { VEHICLE_MODEL_FALLBACK } from "@/lib/vehicles/catalog";

export const dynamic = "force-dynamic";

function formatVehicleName(value: string) {
  const name = value.trim();
  if (!name) return "";
  const match = VEHICLE_MODEL_FALLBACK.find((vehicle) => vehicle.modelName.toLowerCase() === name.toLowerCase());
  return match ? `${match.make} ${match.modelName}` : name;
}

function formatInvoiceListDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  const monthName = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][Number(month) - 1];
  return monthName ? `${day} ${monthName} ${year}` : value;
}

interface Row { key: string; ref: string; href: string; date: string; sortDate: string; customer: string; customerCode: string; vehicle: string; vehicleName: string; service: string; total: number; status: string; historical: boolean; cancelled: boolean }

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSession();
  const q = ((await searchParams).q ?? "").trim();
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const [allCount, paidCount, cancelledCount, historicalCount, historicalPaidCount, historicalCancelledCount, inv, hist] = await Promise.all([
    db.select({ value: count() }).from(invoices),
    db.select({ value: count() }).from(invoices).where(eq(invoices.paymentStatus, "PAID")),
    db.select({ value: count() }).from(invoices).where(eq(invoices.paymentStatus, "CANCELLED")),
    db.select({ value: count() }).from(loyaltyVisits).where(eq(loyaltyVisits.visitType, "historical_paid")),
    db.select({ value: count() }).from(loyaltyVisits).where(and(eq(loyaltyVisits.visitType, "historical_paid"), eq(loyaltyVisits.isCancelled, false))),
    db.select({ value: count() }).from(loyaltyVisits).where(and(eq(loyaltyVisits.visitType, "historical_paid"), eq(loyaltyVisits.isCancelled, true))),
    db.select({ id: invoices.id, invoiceNumber: invoices.invoiceNumber, invoiceDate: invoices.invoiceDate, customerName: invoices.customerName, customerId: customers.id, vehicleNumber: invoices.vehicleNumber, vehicleName: invoices.vehicleName, service: invoices.service, grandTotal: invoices.grandTotal, paymentStatus: invoices.paymentStatus }).from(invoices)
      .leftJoin(customers, or(eq(invoices.customerId, customers.id), and(isNull(invoices.customerId), eq(invoices.customerPhone, customers.customerPhone))))
      .where(q ? or(ilike(invoices.invoiceNumber, like), ilike(invoices.customerName, like), ilike(invoices.customerPhone, like), ilike(invoices.vehicleNumber, like)) : undefined)
      .orderBy(desc(invoices.id)).limit(300),
    db.select({ v: loyaltyVisits, c: loyaltyCards, customerId: customers.id }).from(loyaltyVisits).innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyVisits.loyaltyCardId))
      .leftJoin(customers, eq(loyaltyCards.customerPhone, customers.customerPhone))
      .where(and(eq(loyaltyVisits.visitType, "historical_paid"),
        q ? or(ilike(loyaltyVisits.historicalReference, like), ilike(loyaltyCards.customerName, like), ilike(loyaltyCards.customerPhone, like), ilike(loyaltyCards.vehicleNumber, like)) : undefined))
      .orderBy(desc(loyaltyVisits.id)).limit(300),
  ]);
  const summary = {
    total: (allCount[0]?.value ?? 0) + (historicalCount[0]?.value ?? 0),
    paid: (paidCount[0]?.value ?? 0) + (historicalPaidCount[0]?.value ?? 0),
    cancelled: (cancelledCount[0]?.value ?? 0) + (historicalCancelledCount[0]?.value ?? 0),
  };
  const rows: Row[] = [
    ...inv.map((i): Row => ({ key: `i${i.id}`, ref: i.invoiceNumber, href: `/invoices/${i.invoiceNumber}`, date: formatInvoiceListDate(i.invoiceDate), sortDate: i.invoiceDate, customer: i.customerName, customerCode: i.customerId ? `CUST-${String(i.customerId).padStart(4, "0")}` : "", vehicle: i.vehicleNumber, vehicleName: formatVehicleName(i.vehicleName),
      service: i.service, total: i.grandTotal, status: i.paymentStatus, historical: i.invoiceNumber.toUpperCase().startsWith("HIST-"), cancelled: i.paymentStatus === "CANCELLED" })),
    ...hist.map(({ v, c, customerId }): Row => ({ key: `h${v.id}`, ref: v.historicalReference ?? `HIST-${v.id}`, href: v.historicalReference ? `/invoices/${encodeURIComponent(v.historicalReference)}` : `/loyalty/customer/${encodeURIComponent(c.cardNumber)}`, date: formatInvoiceListDate(v.visitDate), sortDate: v.visitDate, customer: c.customerName, customerCode: customerId ? `CUST-${String(customerId).padStart(4, "0")}` : "", vehicle: c.vehicleNumber, vehicleName: "",
      service: v.serviceName, total: v.historicalAmount ?? 0, status: v.isCancelled ? "CANCELLED" : "HISTORICAL", historical: true, cancelled: v.isCancelled })),
  ].sort((a, b) => b.sortDate.localeCompare(a.sortDate) || b.ref.localeCompare(a.ref)).slice(0, 300);
  return (
    <>
      <div className="invoice-history-summary">
        <div className="invoice-history-summary-card"><strong>{summary.total}</strong><span>Invoices</span></div>
        <div className="invoice-history-summary-card is-paid"><strong>{summary.paid}</strong><span>Paid</span></div>
        <div className="invoice-history-summary-card is-cancelled"><strong>{summary.cancelled}</strong><span>Cancelled</span></div>
      </div>
      <form className="r-search" style={{ display: "flex", gap: 8 }}>
        <input name="q" defaultValue={q} placeholder="Search invoice, customer, phone or vehicle..." className="r-input" />
        <button className="r-btn" type="submit">Search</button>
        {q && <Link href="/invoices" className="r-btn r-btn-ghost">Clear</Link>}
      </form>
      <div className="invoice-history-grid">
        {rows.map((r) => (
          <Link className="invoice-history-card" href={r.href} key={r.key} data-historical={r.historical}>
            <div className="invoice-history-head">
              <div className="invoice-history-ref">
                <span className="invoice-history-icon"><Invoice size={22} color="currentColor" /></span>
                <div><small>R1 INVOICE</small><strong>#{r.ref}</strong>{r.historical && <em>HISTORICAL</em>}</div>
              </div>
              <span className={`invoice-history-status ${r.cancelled ? "is-cancelled" : r.status === "PAID" ? "is-paid" : ""}`}>{r.status}</span>
            </div>
            <div className="invoice-history-customer">
              <span className="invoice-history-avatar"><ContactRound size={20} color="currentColor" /></span>
              <div><strong>{r.customer}</strong>{r.customerCode && <small>{r.customerCode}</small>}</div>
              <div className="invoice-history-date"><CalendarDays size={16} color="var(--red)" /><strong>{r.date}</strong></div>
            </div>
            <div className="invoice-history-details">
              <div className={`invoice-history-detail-card invoice-history-vehicle${r.vehicleName ? "" : " invoice-history-vehicle-no-name"}`}>
                <span className="invoice-history-detail-icon"><CarFront size={19} color="currentColor" /></span>
                <span className="invoice-history-detail-divider" />
                <div className="invoice-history-detail-copy">
                  <strong>{r.vehicle || "—"}</strong>
                  {r.vehicleName && <em className="invoice-history-vehicle-name">{r.vehicleName}</em>}
                </div>
              </div>
              <div className="invoice-history-detail-card invoice-history-service">
                <span className="invoice-history-detail-icon"><MdLocalCarWash size={21} /></span>
                <span className="invoice-history-detail-divider" />
                <div className="invoice-history-detail-copy"><strong>{r.service}</strong></div>
              </div>
            </div>
            <div className="invoice-history-total">
              <div><strong>₹{r.total.toFixed(2)}</strong>{r.historical && !r.ref.startsWith("HIST-") ? <em>Estimated historical amount</em> : null}</div>
              <span className="invoice-history-open">View invoice <b><ArrowUpRight size={16} color="currentColor" /></b></span>
            </div>
            <div className="invoice-history-bottom-accent"/>
          </Link>
        ))}
        {rows.length === 0 && <div className="invoice-history-empty">No invoices found.</div>}
      </div>
    </>
  );
}
