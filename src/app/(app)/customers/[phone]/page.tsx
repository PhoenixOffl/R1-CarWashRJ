import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import Link from "next/link";
import { Phone, Footprints, Banknote, CarFront } from "kubai-icons-react/line";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { customers, invoices, vehicleModels } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { loadCards, showsIndicator } from "@/lib/loyalty/queries";

export const dynamic = "force-dynamic";
const label = { active: "Active", completed: "Completed", expired: "Expired", inactive: "Inactive" } as const;

function customerCode(id: number) {
  return `CUST-${String(id).padStart(4, "0")}`;
}

function normalizePlate(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function displayPlate(value: string) {
  const normalized = normalizePlate(value);
  const match = normalized.match(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{1,4})$/);
  return match ? `${match[1]} ${match[2]} ${match[3]} ${match[4]}` : normalized;
}

export default async function CustomerDetails({ params }: { params: Promise<{ phone: string }> }) {
  await requireSession();
  const { phone: routeKey } = await params;

  let c: typeof customers.$inferSelect | undefined;
  const codeMatch = routeKey.match(/^CUST-(\d+)$/i);
  const legacyIdMatch = routeKey.match(/^id-(\d+)$/i);
  if (codeMatch || legacyIdMatch) {
    const id = Number((codeMatch ?? legacyIdMatch)![1]);
    if (Number.isSafeInteger(id) && id > 0) {
      [c] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
    }
  } else {
    [c] = await db.select().from(customers).where(eq(customers.customerPhone, routeKey)).limit(1);
  }
  if (!c) notFound();

  const inv = await db.select({ id: invoices.id, invoiceNumber: invoices.invoiceNumber, invoiceDate: invoices.invoiceDate, customerName: invoices.customerName, customerPhone: invoices.customerPhone, vehicleNumber: invoices.vehicleNumber, vehicleName: invoices.vehicleName, vehicleCategory: invoices.vehicleCategory, service: invoices.service, grandTotal: invoices.grandTotal, paymentReceived: invoices.paymentReceived, paymentStatus: invoices.paymentStatus }).from(invoices).where(or(eq(invoices.customerId, c.id), ...(c.customerPhone ? [and(isNull(invoices.customerId), eq(invoices.customerPhone, c.customerPhone))] : []))).orderBy(desc(invoices.id));
  const vehicleModelNames = [...new Set(inv.map((invoice) => invoice.vehicleName?.trim()).filter((value): value is string => Boolean(value)))];
  const catalogModels = vehicleModelNames.length
    ? await db.select({ make: vehicleModels.make, modelName: vehicleModels.modelName })
        .from(vehicleModels)
        .where(and(eq(vehicleModels.isActive, true), inArray(vehicleModels.modelName, vehicleModelNames)))
    : [];
  const makesByModel = new Map<string, string>();
  const ambiguousModels = new Set<string>();
  for (const model of catalogModels) {
    if (makesByModel.has(model.modelName) && makesByModel.get(model.modelName) !== model.make) {
      ambiguousModels.add(model.modelName);
    } else {
      makesByModel.set(model.modelName, model.make);
    }
  }
  for (const modelName of ambiguousModels) makesByModel.delete(modelName);
  const cards = c.customerPhone ? await loadCards(db, [c.customerPhone]) : [];
  const anyActive = cards.some(showsIndicator);
  const paidInvoices = inv.filter((i) => i.paymentStatus !== "CANCELLED");
  const spent = paidInvoices.reduce((total, invoice) => total + invoice.paymentReceived, 0);
  const plates = new Map<string, { display: string; vehicleName: string; category: string }>();
  for (const invoice of inv) {
    if (!invoice.vehicleNumber?.trim()) continue;
    const normalized = normalizePlate(invoice.vehicleNumber);
    const existing = plates.get(normalized);
    const storedVehicleName = invoice.vehicleName?.trim() || "";
    const vehicleMake = makesByModel.get(storedVehicleName);
    const vehicleName = vehicleMake ? `${vehicleMake} ${storedVehicleName}` : storedVehicleName;
    if (!existing) {
      plates.set(normalized, {
        display: displayPlate(invoice.vehicleNumber),
        vehicleName,
        category: invoice.vehicleCategory || "Registered vehicle",
      });
    } else if (!existing.vehicleName && vehicleName) {
      // Keep the latest plate/category details, but recover a name from an older invoice if needed.
      existing.vehicleName = vehicleName;
    }
  }

  return (
    <div className="customer-detail-page">
      <section className="customer-detail-hero">
        <div className="customer-detail-heading">
          <div>
            <span className="customer-detail-kicker">{customerCode(c.id)} · CUSTOMER PROFILE</span>
            <h2>{c.customerName}</h2>
          </div>
          {anyActive && <span data-testid="lc-indicator" className="customer-detail-lc" title="Active loyalty card">✓ LC ACTIVE</span>}
        </div>
        <div className="customer-detail-phone">
          <span className="customer-detail-phone-icon" aria-hidden="true"><Phone size={23} color="currentColor" /></span>
          <span><small>PHONE NUMBER</small><strong>{c.customerPhone || "Not provided"}</strong></span>
          {c.customerPhone && (
            <a className="customer-detail-call-label" href={`tel:${c.customerPhone}`} aria-label={`Call ${c.customerPhone}`}>Call</a>
          )}
        </div>
        <div className="customer-detail-stats">
          <div className="customer-detail-stat"><span aria-hidden="true"><Footprints size={19} color="currentColor" /></span><strong>{paidInvoices.length}</strong><small>TOTAL VISITS</small></div>
          <div className="customer-detail-stat"><span aria-hidden="true"><Banknote size={19} color="currentColor" /></span><strong>₹{spent.toFixed(2)}</strong><small>TOTAL SPENT</small></div>
          <div className="customer-detail-stat"><span aria-hidden="true"><CarFront size={19} color="currentColor" /></span><strong>{plates.size}</strong><small>VEHICLES</small></div>
        </div>
      </section>

      <section className="customer-detail-section">
        <div className="customer-detail-section-heading"><div><h2>Vehicles</h2><p>Vehicles registered under this customer</p></div><span>{plates.size} {plates.size === 1 ? "vehicle" : "vehicles"}</span></div>
        {plates.size ? <div className="customer-vehicle-grid">{[...plates.values()].map((vehicle) => (
          <div className={`customer-vehicle-card${vehicle.vehicleName ? " has-vehicle-name" : ""}`} key={normalizePlate(vehicle.display)}><span className="customer-vehicle-icon" aria-hidden="true"><CarFront size={23} color="currentColor" /></span><span className="customer-vehicle-divider" aria-hidden="true" /><div className="customer-vehicle-copy"><strong>{vehicle.display}</strong>{vehicle.vehicleName && <small className="customer-vehicle-name">{vehicle.vehicleName}</small>}</div><small className="customer-vehicle-category">{vehicle.category}</small></div>
        ))}</div> : <p className="r-muted">No vehicles registered.</p>}
      </section>

      <section className="customer-detail-section">
        <div className="customer-detail-section-heading"><div><h2>Loyalty Cards</h2><p>Membership cards and wash progress</p></div><span>{cards.length} {cards.length === 1 ? "card" : "cards"}</span></div>
        <div className="loyalty-customer-grid">
          {cards.map((card) => (
            <Link className="loyalty-customer-card" href={`/loyalty/customer/${encodeURIComponent(card.cardNumber)}`} key={card.id}>
              <div className="customer-card-top">
                <div className="customer-card-identity"><h3>{c.customerName}</h3><span>{card.customerPhone}</span></div>
                <div className="customer-card-badges"><span className={`customer-state-badge customer-state-${card.effective}`}>{label[card.effective]}</span></div>
              </div>
              <div className="customer-card-main">
                <div><span>Physical card</span><strong>{card.cardNumber}</strong></div>
                <div><span>Plan</span><strong>{card.plan === "prepaid" ? "Prepaid" : "Pay Per Wash"}</strong></div>
                <div><span>Vehicle</span><strong>{card.vehicleNumber || "—"}</strong><small className="customer-card-category">{card.vehicleCategory || "—"}</small></div>
                <div><span>{card.plan === "prepaid" ? "Prepaid credits" : "Paid washes"}</span><strong>{card.plan === "prepaid" ? `${card.creditsRemaining} remaining` : `${card.rewardTaken ? 5 : Math.min(card.paidVisits, 5)} / 5`}</strong></div>
              </div>
              <div className="customer-card-footer"><span>Expires {card.expiryDate || "Not set"}</span><span className="customer-card-arrow">View loyalty card →</span></div>
            </Link>
          ))}
          {cards.length === 0 && <div className="loyalty-customer-empty">No loyalty cards found.</div>}
        </div>
      </section>

      <section className="customer-detail-section">
        <div className="customer-detail-section-heading"><div><h2>Invoice History</h2><p>Previous services and payments</p></div><span>{inv.length} {inv.length === 1 ? "invoice" : "invoices"}</span></div>
        {inv.length === 0 ? <p className="r-muted">No invoice history found for this customer.</p> : <div className="customer-invoice-list">
          {inv.map((invoice) => (
            <Link className="customer-invoice-card" href={`/invoices/${encodeURIComponent(invoice.invoiceNumber)}`} key={invoice.id}>
              <div className="customer-invoice-top">
                <div><small>INVOICE</small><strong>{invoice.invoiceNumber}</strong></div>
                <span className={invoice.paymentStatus === "CANCELLED" ? "customer-invoice-status is-cancelled" : invoice.paymentStatus === "PAID" ? "customer-invoice-status is-paid" : "customer-invoice-status"}>{invoice.paymentStatus}</span>
              </div>
              <div className="customer-invoice-meta">
                <div><small>DATE</small><strong>{invoice.invoiceDate}</strong></div>
                <div><small>VEHICLE</small><strong>{invoice.vehicleNumber ? displayPlate(invoice.vehicleNumber) : "—"}</strong></div>
                <div><small>SERVICE</small><strong>{invoice.service}</strong></div>
              </div>
              <div className="customer-invoice-footer"><strong>₹{invoice.grandTotal.toFixed(2)}</strong><span className="customer-invoice-view">View invoice →</span></div>
            </Link>
          ))}
        </div>}
      </section>

      <div className="customer-detail-back"><Link href="/customers" className="r-btn">← Back to Customers</Link></div>
    </div>
  );
}
