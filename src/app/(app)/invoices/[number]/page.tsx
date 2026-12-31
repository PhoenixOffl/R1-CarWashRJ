import Image from "next/image";
import { GrServices } from "react-icons/gr";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/db/client";
import { customers, invoiceItems, invoicePayments, invoices, loyaltyCards, loyaltyVisits, vehicleModels } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import InvoiceActions from "./InvoiceActions";

export const dynamic = "force-dynamic";
const rs = (n: number) => `₹${Math.round(n)}`;

function PaymentOverviewIcon({ type, className = "" }: { type: "receipt" | "tag" | "card" | "wallet" | "cash" | "upi"; className?: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" {...common}>
      {type === "receipt" && <><path d="M4 3.5h16v17l-3-2-3 2-2-2-2 2-3-2-3 2z" /><path d="M8 8h8M8 12h8" /></>}
      {type === "tag" && <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3.4 13.4a2 2 0 0 1 0-2.8l7.2-7.2A2 2 0 0 1 12 2.8h6a3.2 3.2 0 0 1 3.2 3.2v6a2 2 0 0 1-.6 1.4Z" /><circle cx="16.2" cy="7.8" r="1.1" /></>}
      {type === "card" && <><rect x="2.8" y="4.8" width="18.4" height="14.4" rx="2.2" /><path d="M3 9h18M7 14h4" /></>}
      {type === "wallet" && <><path d="M4 6.5h14a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z" /><path d="M3.5 7 16 3.5a2 2 0 0 1 2.5 1.9v1.1" /><path d="M20 11h-5a2 2 0 0 0 0 4h5z" /><circle cx="15.5" cy="13" r=".5" /></>}
      {type === "cash" && <><rect x="2.5" y="5" width="19" height="14" rx="2" /><circle cx="12" cy="12" r="3" /><path d="M5.5 8h.01M18.5 16h.01" /></>}
      {type === "upi" && <><rect x="6" y="2.5" width="12" height="19" rx="2.2" /><path d="M10 17.5h4M10 7l-2 5h3l-1 3 6-6h-4l1-2z" /></>}
    </svg>
  );
}

const formatInvoiceDate = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  const monthName = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][Number(month) - 1];
  return monthName ? `${day} ${monthName} ${year}` : value;
};

type InvoiceView = {
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  customerId: number | null;
  customerPhone: string | null;
  vehicleNumber: string | null;
  vehicleName: string;
  vehicleCategory: string;
  paymentMethod: string;
  paymentReceived: number;
  paymentStatus: string;
  discount: number;
  grandTotal: number;
  balanceDue: number;
};
type InvoiceLine = { id: number; serviceName: string; price: number; quantity: number };

export default async function InvoicePage({ params }: { params: Promise<{ number: string }> }) {
  const s = await requireSession();
  const { number } = await params;

  let inv: InvoiceView;
  let items: InvoiceLine[];
  let paymentAllocations: { method: string; amount: number }[] = [];
  let historical = false;
  let standaloneHistorical = false;
  let historicalNotes = "";

  if (number.toUpperCase().startsWith("HIST-")) {
    const [standalone] = await db.select({
      invoiceNumber: invoices.invoiceNumber, invoiceDate: invoices.invoiceDate,
      customerName: invoices.customerName, customerId: invoices.customerId,
      customerPhone: invoices.customerPhone, vehicleNumber: invoices.vehicleNumber,
      vehicleName: invoices.vehicleName, vehicleCategory: invoices.vehicleCategory,
      paymentMethod: invoices.paymentMethod, paymentReceived: invoices.paymentReceived,
      paymentStatus: invoices.paymentStatus, discount: invoices.discount,
      grandTotal: invoices.grandTotal, balanceDue: invoices.balanceDue,
    }).from(invoices).where(eq(invoices.invoiceNumber, number)).limit(1);

    if (standalone) {
      historical = true;
      standaloneHistorical = true;
      inv = standalone;
      const lines = await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceNumber, number));
      items = lines.map((item) => ({ ...item, quantity: 1 }));
      paymentAllocations = await db.select({ method: invoicePayments.method, amount: invoicePayments.amount })
        .from(invoicePayments).where(eq(invoicePayments.invoiceNumber, number));
    } else {
      const [record] = await db.select({ visit: loyaltyVisits, card: loyaltyCards })
        .from(loyaltyVisits).innerJoin(loyaltyCards, eq(loyaltyCards.id, loyaltyVisits.loyaltyCardId))
        .where(and(eq(loyaltyVisits.historicalReference, number), eq(loyaltyVisits.visitType, "historical_paid")))
        .limit(1);
      if (!record) notFound();
      const { visit, card } = record;
      const amount = visit.historicalAmount;
      if (amount == null) notFound();
      const [customerProfile] = card.customerPhone
        ? await db.select({ id: customers.id }).from(customers).where(eq(customers.customerPhone, card.customerPhone)).limit(1)
        : [];
      historical = true;
      historicalNotes = visit.notes;
      inv = {
        invoiceNumber: visit.historicalReference ?? number, invoiceDate: visit.visitDate,
        customerName: card.customerName, customerId: customerProfile?.id ?? null, customerPhone: card.customerPhone,
        vehicleNumber: card.vehicleNumber, vehicleName: "", vehicleCategory: visit.vehicleCategory || card.vehicleCategory,
        paymentMethod: "Historical", paymentReceived: amount,
        paymentStatus: visit.isCancelled ? "CANCELLED" : "PAID", discount: 0,
        grandTotal: amount, balanceDue: 0,
      };
      items = [{ id: visit.id, serviceName: visit.serviceName || "Wash", price: amount, quantity: 1 }];
    }
  } else {
    const [regularInvoice] = await db.select({
      invoiceNumber: invoices.invoiceNumber, invoiceDate: invoices.invoiceDate,
      customerName: invoices.customerName, customerId: invoices.customerId,
      customerPhone: invoices.customerPhone, vehicleNumber: invoices.vehicleNumber,
      vehicleName: invoices.vehicleName, vehicleCategory: invoices.vehicleCategory,
      paymentMethod: invoices.paymentMethod, paymentReceived: invoices.paymentReceived,
      paymentStatus: invoices.paymentStatus, discount: invoices.discount,
      grandTotal: invoices.grandTotal, balanceDue: invoices.balanceDue,
    }).from(invoices).where(eq(invoices.invoiceNumber, number)).limit(1);
    if (!regularInvoice) notFound();
    const regularItems = await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceNumber, number));
    paymentAllocations = await db.select({ method: invoicePayments.method, amount: invoicePayments.amount })
      .from(invoicePayments).where(eq(invoicePayments.invoiceNumber, number));
    inv = regularInvoice;
    items = regularItems.map((item) => ({ ...item, quantity: 1 }));
  }

  let vehicleDisplayName = inv.vehicleName.trim();
  if (vehicleDisplayName) {
    const [catalogMatch] = await db.select({ make: vehicleModels.make })
      .from(vehicleModels)
      .where(and(eq(vehicleModels.isActive, true), eq(vehicleModels.modelName, vehicleDisplayName)))
      .limit(1);
    if (catalogMatch && !vehicleDisplayName.toLowerCase().startsWith(catalogMatch.make.toLowerCase() + " ")) {
      vehicleDisplayName = `${catalogMatch.make} ${vehicleDisplayName}`;
    }
  }

  const cancelled = inv.paymentStatus === "CANCELLED";
  const subtotal = items.reduce((total, item) => total + item.price, 0);
  const statusClass = inv.paymentStatus === "PAID" ? "paid"
    : inv.paymentStatus === "UNPAID" ? "unpaid"
    : cancelled ? "cancelled" : "partial";

  return (
    <>
      <article className="inv">
        <div className="inv-header">
          <div className="inv-brand-top">
            <div className="inv-logo-wrap"><Image src="/r1-logo-cropped.png" width={150} height={150} alt="R1 Car Wash logo" className="inv-logo" priority unoptimized /></div>
            <div className="inv-brand-main">
              <h1 className="inv-name"><Image src="/r1-wordmark.png" width={1163} height={177} alt="R1 Car Wash" className="inv-wordmark-image" priority unoptimized /></h1>
              <div className="inv-sub"><span>PREMIUM CARE • PERFECT FINISH</span></div>
              <div className="inv-contact-row">
                <span className="inv-contact-item">
                  <svg className="inv-contact-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h3l2 5-2 1.5a14 14 0 0 0 6.5 6.5L16 14l5 2v3a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2Z" /></svg>
                  9500651089
                </span>
                <span className="inv-contact-item">
                  <svg className="inv-contact-icon inv-instagram" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".8" className="inv-instagram-dot" /></svg>
                  @r1carwash_official
                </span>
              </div>
            </div>
          </div>
          <div className="inv-business-info">
            <div className="inv-info-line">
              <svg className="inv-info-icon inv-location-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-7.2 8-13a8 8 0 1 0-16 0c0 5.8 8 13 8 13Z" /><circle cx="12" cy="9" r="3" /></svg>
              <span className="inv-address-text">85/2 Dinnur, Denkanikottai Road, Amman Nagar, Hosur, Tamil Nadu – 635110</span>
            </div>
            <div className="inv-info-line">
              <svg className="inv-info-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l4 2" /></svg>
              <strong>8:00 AM – 9:00 PM</strong><span className="inv-open-daily">Open Daily</span>
            </div>
          </div>
        </div>
        <section className="inv-identity-section" aria-label="Invoice and customer details">
          <div className="inv-title">
            <div className="inv-title-copy">
              <span className="inv-copy-label">CUSTOMER COPY</span>
              <h2>INVOICE</h2>
              <span className="inv-title-caption">SERVICE INVOICE</span>
            </div>
            <div className="inv-meta-panel">
              <span className="inv-meta-label">{historical ? "REFERENCE" : "INVOICE REFERENCE"}</span>
              <strong className="inv-number">{inv.invoiceNumber}</strong>
              <span className="inv-meta-date"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>{formatInvoiceDate(inv.invoiceDate)}</span>
            </div>
          </div>

          <div className="inv-customer-profile">
            <div className="inv-customer-hero" style={{ borderTop: 0, borderBottom: 0, padding: "9px 19px 8px" }}>
              <span style={{ display: "block", marginBottom: 8, color: "#d71920", fontSize: 10, lineHeight: 1.2, fontWeight: 900, letterSpacing: 1.1 }}>R1 / BILL TO</span>
              <div className="inv-profile-heading" style={{ gap: 12 }}>
                <strong style={{ color: "#171717", fontSize: 17, lineHeight: 1.2, fontWeight: 900, letterSpacing: .15 }}>CUSTOMER PROFILE</strong>
                <span className="inv-customer-type" style={{ marginLeft: "auto", whiteSpace: "nowrap", background: "#f1f1f1", borderColor: "#e5e5e5", color: "#555" }}>{inv.customerId ? `CUST-${String(inv.customerId).padStart(4, "0")}` : "WALK-IN"}</span>
              </div>
              <div aria-hidden="true" style={{ height: 1, background: "#e5e5e5", margin: "9px 0 11px" }} />
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <span className="inv-profile-symbol" style={{ flex: "0 0 50px", width: 50, height: 50 }}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></span>
                <span aria-hidden="true" style={{ width: 1, height: 48, flex: "0 0 1px", background: "#d8d8d8" }} />
                <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 7 }}>
                  <h3 style={{ margin: 0 }}>{inv.customerName}</h3>
                  <div className="inv-profile-phone"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h3l2 5-2 1.5a14 14 0 0 0 6.5 6.5L16 14l5 2v3a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1-2-2Z"/></svg><span aria-hidden="true" style={{ width: 1, height: 18, flex: "0 0 1px", background: "#d8d8d8", margin: "0 2px" }} /><span style={{ color: "#222", fontWeight: 700 }}>{inv.customerPhone || "Phone number unavailable"}</span></div>
                </div>
              </div>
              <div aria-hidden="true" style={{ height: 1, background: "#e5e5e5", margin: "10px 0 0" }} />
            </div>
            <div className="inv-vehicle-details" style={{ display: "grid", gridTemplateColumns: "minmax(0, .9fr) minmax(0, 1.1fr)", gap: 10, padding: "4px 10px 12px" }}>
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 13, minWidth: 0, padding: "13px 12px", border: "1px solid #e9e9e9", borderRadius: 12, background: "#f8f8f8" }}>
                <span style={{ color: "#777", fontSize: 9, lineHeight: 1.25, fontWeight: 850, letterSpacing: .65 }}>VEHICLE CATEGORY</span>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 7, minWidth: 0 }}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: 27, height: 27, flex: "0 0 27px", fill: "none", stroke: "#d71920", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" }}><path d="M5 11 6.8 6.5A2.2 2.2 0 0 1 8.9 5h6.2a2.2 2.2 0 0 1 2.1 1.5L19 11"/><path d="M3.5 11h17v7h-17zM5.5 18v2M18.5 18v2M3.5 14h17M7 15.5h.01M17 15.5h.01"/></svg>
                  <span aria-hidden="true" style={{ width: 1, height: 32, flex: "0 0 1px", background: "#d8d8d8" }} />
                  <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: vehicleDisplayName ? 5 : 0 }}>
                    {vehicleDisplayName && <strong style={{ color: "#171717", fontSize: 12, lineHeight: 1.2, fontWeight: 900 }}>{vehicleDisplayName}</strong>}
                    <strong style={{ minWidth: 0, color: vehicleDisplayName ? "#666" : "#171717", fontSize: vehicleDisplayName ? 10 : 12, lineHeight: 1.2, fontWeight: vehicleDisplayName ? 600 : 850, whiteSpace: "nowrap" }}>{inv.vehicleCategory}</strong>
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 13, minWidth: 0, padding: "13px 12px", border: "1px solid #e9e9e9", borderRadius: 12, background: "#f8f8f8" }}>
                <span style={{ color: "#777", fontSize: 9, lineHeight: 1.25, fontWeight: 850, letterSpacing: .65 }}>REG NO. / VEHICLE ID</span>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 9, minWidth: 0 }}>
                  <svg viewBox="0 0 32 24" aria-hidden="true" style={{ width: 30, height: 24, flex: "0 0 30px", fill: "none", stroke: "#d71920", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" }}><rect x="1.5" y="2" width="29" height="20" rx="3"/><path d="M6 7h20M7 17h18"/><circle cx="5" cy="12" r=".7" fill="#d71920" stroke="none"/><circle cx="27" cy="12" r=".7" fill="#d71920" stroke="none"/></svg>
                  <span aria-hidden="true" style={{ width: 1, height: 32, flex: "0 0 1px", background: "#d8d8d8" }} />
                  <strong style={{ minWidth: 0, color: "#171717", fontSize: 12, lineHeight: 1.2, fontWeight: 900, letterSpacing: .1, whiteSpace: "nowrap" }}>{inv.vehicleNumber || "—"}</strong>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="inv-services" aria-label="Service breakdown">
          <div className="inv-services-panel">
            <div className="inv-services-heading">
              <div className="inv-services-title-group">
                <span className="inv-services-eyebrow">R1 / SERVICE DETAILS</span>
                <h3>Services</h3>
              </div>
              <span className="inv-services-icon" aria-hidden="true">
                <GrServices className="inv-services-gears-icon" aria-hidden="true" />
              </span>
            </div>
            <div className="inv-services-accent" />
            <div className="inv-service-list">
              {items.map((item) => (
                <div className="inv-service-row" key={item.id}>
                  <article className="inv-service-card inv-service-name-card">
                    <span className="inv-service-card-icon" aria-hidden="true">
                      {item.serviceName.toLowerCase().includes("interior") ? (
                        <svg viewBox="0 0 24 24">
                          <path d="M7 20h10M9 20l1-4h4l1 4M10 16V9a2 2 0 0 1 4 0v7M12 5V3M8 7 6.5 5.5M16 7l1.5-1.5M7 11H5M19 11h-2" />
                          <path d="M10 12h4" />
                        </svg>
                      ) : item.serviceName.toLowerCase().includes("wash") ? (
                        <svg viewBox="0 0 24 24">
                          <path d="M12 3.5S6.5 10 6.5 14.5a5.5 5.5 0 0 0 11 0C17.5 10 12 3.5 12 3.5Z" />
                          <path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24"><path d="M5 11 6.8 6.5A2.2 2.2 0 0 1 8.9 5h6.2a2.2 2.2 0 0 1 2.1 1.5L19 11"/><path d="M3.5 11h17v7h-17zM5.5 18v2M18.5 18v2M3.5 14h17M7 15.5h.01M17 15.5h.01"/></svg>
                      )}
                    </span>
                    <span className="inv-service-card-divider" aria-hidden="true" />
                    <div className="inv-service-card-copy">
                      <strong className="inv-service-name">{item.serviceName}</strong>
                      <span className="inv-service-meta">SERVICE</span>
                      {item.quantity > 1 && (
                        <span className="inv-service-calculation">{rs(item.price)} × {item.quantity}</span>
                      )}
                    </div>
                  </article>
                  <article className="inv-service-card inv-service-price-card">
                    <span className="inv-service-card-icon inv-service-price-icon" aria-hidden="true">₹</span>
                    <span className="inv-service-card-divider" aria-hidden="true" />
                    <div className="inv-service-card-copy inv-service-price-copy">
                      <strong className="inv-service-amount">{Math.round(item.price * item.quantity)}</strong>
                      <span className="inv-service-meta">PRICE</span>
                    </div>
                  </article>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="inv-payment-overview" aria-label="Payment overview">
          <div className="inv-payment-overview-head">
            <div>
              <span className="inv-payment-eyebrow">R1 / BILLING</span>
              <h3>Payment Overview</h3>
            </div>
            <span data-testid="invoice-status" className={`inv-payment-status ${statusClass}`}>{inv.paymentStatus}</span>
          </div>
          <div className="inv-payment-breakdown">
            <div className="inv-payment-mini-card">
              <div className="inv-payment-mini-value">
                <PaymentOverviewIcon type="receipt" className="inv-payment-card-icon inv-payment-card-icon-red" />
                <div className="inv-payment-mini-copy">
                  <strong>{rs(subtotal)}</strong>
                  <span className="inv-payment-label">Subtotal</span>
                </div>
              </div>
            </div>
            <div className="inv-payment-mini-card">
              <div className="inv-payment-mini-value">
                <PaymentOverviewIcon type="tag" className="inv-payment-card-icon inv-payment-card-icon-red" />
                <div className="inv-payment-mini-copy">
                  <strong className={inv.discount > 0 ? "is-discount" : ""}>{inv.discount > 0 ? "− " : ""}{rs(inv.discount)}</strong>
                  <span className="inv-payment-label">Discount</span>
                </div>
              </div>
            </div>
          </div>
          <div className="inv-payment-total">
            <span className="inv-payment-total-label">TOTAL AMOUNT</span>
            <strong>{rs(inv.grandTotal)}</strong>
          </div>
          {cancelled ? (
            <div className="inv-payment-cancelled-card" role="status">
              <span className="inv-payment-cancelled-mark" aria-hidden="true">×</span>
              <div className="inv-payment-cancelled-copy">
                <strong>INVOICE CANCELLED</strong>
                <span>This invoice is no longer valid.</span>
              </div>
            </div>
          ) : paymentAllocations.length > 1 ? (
            <div className="inv-payment-split-methods" aria-label="Split payment methods">
              {paymentAllocations.map((payment, index) => (
                <div className="inv-payment-split-card" key={`${payment.method}-${index}`}>
                  <div className="inv-payment-inline-value">
                    <PaymentOverviewIcon type={/cash/i.test(payment.method) ? "cash" : /upi|gpay|google pay|phonepe|paytm/i.test(payment.method) ? "upi" : "card"} className="inv-payment-card-icon inv-payment-card-icon-green" />
                    <div className="inv-payment-detail-copy">
                      <strong>{rs(payment.amount)}</strong>
                      <span className="inv-payment-detail-label">{payment.method}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="inv-payment-settlement">
              <div className="inv-payment-detail-card">
                <div className="inv-payment-inline-value">
                  <PaymentOverviewIcon type="card" className="inv-payment-card-icon inv-payment-card-icon-green" />
                  <div className="inv-payment-detail-copy">
                    <strong>{inv.paymentMethod}</strong>
                    <span className="inv-payment-detail-label">PAYMENT METHOD</span>
                  </div>
                </div>
                {inv.paymentStatus !== "PAID" && <span className="inv-payment-received">{rs(inv.paymentReceived)} received</span>}
              </div>
              <div className="inv-payment-detail-card inv-payment-balance">
                <div className="inv-payment-inline-value">
                  <PaymentOverviewIcon type="wallet" className="inv-payment-card-icon inv-payment-card-icon-green" />
                  <div className="inv-payment-detail-copy">
                    <strong>{rs(inv.balanceDue)}</strong>
                    <span className="inv-payment-detail-label">BALANCE DUE</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        <div className={`inv-notes inv-notes-after-payment${historical && !standaloneHistorical ? " inv-notes-historical" : ""}`}>
          {historical && !standaloneHistorical ? (
            <>
              <b>Historical Notes</b>
              {historicalNotes || "No additional notes recorded."}
            </>
          ) : (
            <div className="inv-note-inline">
              <span className="inv-note-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24"><path d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z"/><path d="M14 3.75v4h4M8.5 12h7M8.5 15.5h7"/></svg>
              </span>
              <span className="inv-note-divider" aria-hidden="true" />
              <span className="inv-note-copy">
                <span className="inv-note-primary">Please check your vehicle before leaving.</span>
                <span className="inv-note-secondary">Thank you for choosing R1 Car Wash.</span>
              </span>
            </div>
          )}
        </div>

        <div className="inv-footer"><b>Thank you for choosing R1 Car Wash!</b><small>PREMIUM CARE • PERFECT FINISH</small></div>
      </article>
      <div className="inv-actions no-print">
        <InvoiceActions number={number} canEdit={!historical && s.role === "admin" && !cancelled}
          canCancel={s.role === "admin" && !cancelled}
          invoice={{
            invoiceNumber: inv.invoiceNumber, invoiceDate: inv.invoiceDate, customerName: inv.customerName, customerId: inv.customerId,
            customerPhone: inv.customerPhone ?? "", vehicleCategory: inv.vehicleCategory, vehicleName: vehicleDisplayName, vehicleNumber: inv.vehicleNumber ?? "",
            paymentMethod: inv.paymentMethod, paymentReceived: inv.paymentReceived, paymentStatus: inv.paymentStatus,
            discount: inv.discount, grandTotal: inv.grandTotal, balanceDue: inv.balanceDue, subtotal,
            paymentAllocations, historical, historicalNotes,
            items: items.map((item) => ({ serviceName: item.serviceName, price: item.price, quantity: 1 }))
          }} />
      </div>
    </>
  );
}
