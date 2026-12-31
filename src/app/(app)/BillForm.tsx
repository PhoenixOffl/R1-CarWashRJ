"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIES } from "@/lib/billing/categories";
import { VEHICLE_MODEL_FALLBACK } from "@/lib/vehicles/catalog";

import { submitBill, submitHistoricalBill } from "./actions";

interface Indicator { cardNumber: string; plan: "pay_per_wash" | "prepaid"; paidVisits: number; creditsRemaining: number; next: "paid" | "prepaid" | "free" }
interface Item { name: string; price: string }
const localToday = () => { const d = new Date(); const offset = d.getTimezoneOffset(); return new Date(d.getTime() - offset * 60_000).toISOString().slice(0, 10); };

export default function BillForm({ billToken, prices }: { billToken: string; prices: Record<string, Record<string, number>> }) {
  const catalogPrice = (c: string, n: string): number | null => prices[c]?.[n] ?? null;
  const serviceNames = (c: string) => Object.keys(prices[c] ?? {});
  const router = useRouter();
  const [invoiceMode, setInvoiceMode] = useState<"new" | "old">("new");
  const [historicalDate, setHistoricalDate] = useState(localToday);
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const [plate, setPlate] = useState(""); const [category, setCategory] = useState<string>("");
  const [vehicleName, setVehicleName] = useState(""); const [vehicleSuggestions, setVehicleSuggestions] = useState<{make:string;modelName:string;vehicleCategory:string}[]>([]);
  const [items, setItems] = useState<Item[]>([{ name: "", price: "" }]);
  const [discount, setDiscount] = useState(""); const [received, setReceived] = useState("");
  const [method, setMethod] = useState<"CASH" | "UPI" | "CARD">("CASH");
  const [paymentMode, setPaymentMode] = useState<"single" | "split">("single");
  const [cash, setCash] = useState(""); const [upi, setUpi] = useState(""); const [cardPay, setCardPay] = useState("");
  const [indicator, setIndicator] = useState<Indicator | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const autoPlate = useRef<string | null>(null), autoCat = useRef<string | null>(null);

  // A typed price wins; otherwise the official price; otherwise 0 (same rule the server applies).
  const priceOf = (i: Item) => i.price !== "" ? (parseFloat(i.price) || 0) : (catalogPrice(category, i.name.trim()) ?? 0);
  const subtotal = items.reduce((s, i) => s + priceOf(i), 0);
  const disc = Math.min(parseFloat(discount) || 0, subtotal);
  const total = Math.max(subtotal - disc, 0);
  const free = indicator?.next === "free", prepaid = indicator?.next === "prepaid";
  const splitTotal = (Number(cash)||0)+(Number(upi)||0)+(Number(cardPay)||0);
  const payments = ([["CASH",cash],["UPI",upi],["CARD",cardPay]] as const).filter(([,v])=>Number(v)>0).map(([method,v])=>({method,amount:Number(v)}));
  const paymentSummary = free ? "Loyalty reward" : prepaid ? "Prepaid credit" : paymentMode === "split"
    ? ([["Cash", cash], ["UPI", upi], ["Card", cardPay]] as const).filter(([, value]) => Number(value) > 0).map(([label, value]) => `${label} ₹${Number(value).toFixed(2)}`).join(" · ") || "No payment entered"
    : `${method === "CASH" ? "Cash" : method === "UPI" ? "UPI" : "Card"} · ₹${(Number(received) || 0).toFixed(2)}`;

  // Flask pre-fills the received amount with the current total whenever services or discount change.
  useEffect(() => { if (!free && !prepaid) setReceived(total.toFixed(2)); }, [total, free, prepaid]);

  useEffect(() => {
    const query = vehicleName.trim().toLowerCase();
    if (!query) { setVehicleSuggestions([]); return; }
    const localMatches = VEHICLE_MODEL_FALLBACK.filter((v) =>
      v.modelName.toLowerCase().includes(query) || v.make.toLowerCase().includes(query)
    );
    setVehicleSuggestions(localMatches.slice(0, 10));
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/vehicle-models?q=${encodeURIComponent(vehicleName.trim())}`, { cache: "no-store" });
        if (!response.ok) return;
        const databaseMatches = await response.json();
        if (Array.isArray(databaseMatches) && databaseMatches.length) {
          const combined = [...databaseMatches, ...localMatches];
          const unique = combined.filter((v, i) => combined.findIndex((x) => x.make === v.make && x.modelName === v.modelName) === i);
          setVehicleSuggestions(unique.slice(0, 12));
        }
      } catch {
        // Local catalogue remains available when the API or database is temporarily unavailable.
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [vehicleName]);

  function chooseVehicleModel(value: string) {
    setVehicleName(value);
    const match = vehicleSuggestions.find((v) => `${v.make} ${v.modelName}`.toLowerCase() === value.toLowerCase() || v.modelName.toLowerCase() === value.toLowerCase());
    if (match) setCategory(match.vehicleCategory);
  }

  // Lookup 1: phone number retrieves the customer's saved name and loyalty indicator.
  useEffect(() => {
    const id = setTimeout(async () => {
      if (!/^\d{10}$/.test(phone)) { setIndicator(null); return; }
      try {
        const q = new URLSearchParams({ lookup: "phone", phone, category, plate });
        const response = await fetch(`/api/billing-lookup?${q}`, { cache: "no-store" });
        if (!response.ok) { setIndicator(null); return; }
        const data = await response.json();
        if (data.customer) {
          setName((current) => current || data.customer.name || "");
          if (data.customer.vehicleNumber && (!plate || plate === autoPlate.current)) {
            autoPlate.current = data.customer.vehicleNumber;
            setPlate(data.customer.vehicleNumber);
          }
          if (data.customer.vehicleCategory && (CATEGORIES as readonly string[]).includes(data.customer.vehicleCategory) && (!category || category === autoCat.current)) {
            autoCat.current = data.customer.vehicleCategory;
            setCategory(data.customer.vehicleCategory);
          }
          if (data.customer.vehicleName) setVehicleName((current) => current || data.customer.vehicleName);
        }
        setIndicator(data.indicator ?? null);
      } catch { setIndicator(null); }
    }, 250);
    return () => clearTimeout(id);
  }, [phone, category, plate]);

  // Lookup 2: registration number independently retrieves the matching customer and vehicle.
  useEffect(() => {
    const normalized = plate.trim().toUpperCase();
    if (normalized.length < 5) return;
    const id = setTimeout(async () => {
      try {
        const q = new URLSearchParams({ lookup: "vehicle", plate: normalized, phone });
        const response = await fetch(`/api/billing-lookup?${q}`, { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (!data.customer) return;
        setName((current) => current || data.customer.name || "");
        setPhone((current) => current || data.customer.phone || "");
        setVehicleName((current) => current || data.customer.vehicleName || "");
        if (data.customer.vehicleCategory && (CATEGORIES as readonly string[]).includes(data.customer.vehicleCategory)) {
          setCategory(data.customer.vehicleCategory);
        }
      } catch {
        // Keep the entered form values if lookup is temporarily unavailable.
      }
    }, 350);
    return () => clearTimeout(id);
  }, [plate]);

  function save() {
    setMsg(null);
    if (!category || !(CATEGORIES as readonly string[]).includes(category)) {
      setMsg({ ok: false, text: "Please select a vehicle type before generating the invoice." });
      return;
    }
    start(async () => {
      const historicalItems = items.filter((i) => i.name.trim()).map((i) => ({ name: i.name, price: i.price === "" ? null : parseFloat(i.price) }));
      if (invoiceMode === "old") {
        const oldRes = await submitHistoricalBill({
          invoiceDate: historicalDate, customerName: name, customerPhone: phone,
          vehicleNumber: plate, vehicleName: vehicleName.trim(),
          vehicleCategory: category as (typeof CATEGORIES)[number],
          items: historicalItems, discount: parseFloat(discount) || 0, paymentMethod: method,
        });
        if (oldRes.ok) router.push(`/invoices/${encodeURIComponent(oldRes.result.invoiceNumber)}`);
        else setMsg({ ok: false, text: oldRes.error });
        return;
      }
      const res = await submitBill({
        customerName: name, customerPhone: phone, vehicleNumber: plate, vehicleName: vehicleName.trim(), vehicleCategory: category as (typeof CATEGORIES)[number],
        items: historicalItems,
        discount: parseFloat(discount) || 0, paymentReceived: prepaid || free ? 0 : paymentMode === "split" ? splitTotal : (received === "" ? total : parseFloat(received) || 0),
        paymentMethod: prepaid ? "PREPAID" : free ? "LOYALTY REWARD" : method, payments: paymentMode === "split" && !prepaid && !free ? payments : undefined, billToken,
      });
      if (res.ok) { router.push(`/invoices/${encodeURIComponent(res.result.invoiceNumber)}`); }
      else setMsg({ ok: false, text: res.error });
    });
  }

  return (
    <div className="r-narrow r-billing-studio" style={{ margin: "0 auto" }}>
      {invoiceMode === "new" && indicator && (
        <div className="r-notice">
          <span data-testid="lc-indicator" className="lc-badge" style={{ marginLeft: 0, marginRight: 8 }}>LC</span>
          Card {indicator.cardNumber}: {free ? "this wash is FREE (6th wash)" : prepaid ? `1 prepaid credit will be used (${indicator.creditsRemaining} left)` : `${indicator.paidVisits} of 5 paid washes. Pay in full to count this wash`}
        </div>)}
      <section className="r-billing-block">
        <h2 className="r-billing-top-heading"><span className="r-billing-heading-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.5-3.4 3.1-5.5 7-5.5s6.5 2.1 7 5.5"/></svg></span><span>Customer Details</span></h2>
        <div className={`r-billing-toggle ${invoiceMode === "old" ? "is-old" : "is-new"}`} role="group" aria-label="Invoice type" style={{ marginBottom: 12 }}>
          <button type="button" className={invoiceMode === "new" ? "is-active" : ""} onClick={() => setInvoiceMode("new")}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg> New Invoice
          </button>
          <button type="button" className={invoiceMode === "old" ? "is-active" : ""} onClick={() => setInvoiceMode("old")}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg> Old Invoice
          </button>
        </div>
        {invoiceMode === "old" && (
          <div className="r-historical-notice" role="note">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4.5" width="18" height="17" rx="2"/><path d="M16 2v5M8 2v5M3 9h18"/></svg>
            <div><strong>Historical Invoice</strong><span>Create an invoice for a past wash (completed earlier).</span></div>
          </div>
        )}
        <div className="r-billing-section">
        <label className="r-field"><span>Customer Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter customer name" className="r-input" /></label>
        <label className="r-field"><span>Customer Phone</span><input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" placeholder="Enter phone number" className="r-input" /></label>
        <label className="r-field"><span>Vehicle Number</span><input value={plate} onChange={(e) => { autoPlate.current = null; setPlate(e.target.value.toUpperCase()); }} placeholder="Example: TN 70 AB 1234" autoCapitalize="characters" spellCheck={false} autoComplete="off" className="r-input" /></label>
        <div className="r-billing-vehicle-grid">
          <label className="r-field"><span>Vehicle Name</span><div className="r-vehicle-autocomplete">
            <input value={vehicleName} onChange={(e) => { setVehicleName(e.target.value); const match = vehicleSuggestions.find((v) => v.modelName.toLowerCase() === e.target.value.trim().toLowerCase()); if (match) setCategory(match.vehicleCategory); }} placeholder="Search vehicle model" autoComplete="off" className="r-input" aria-label="Search vehicle model" />
            {vehicleName.trim().length > 0 && vehicleSuggestions.length > 0 && <div className="r-vehicle-suggestions" role="listbox">{vehicleSuggestions.map((v) => <button type="button" role="option" aria-selected={vehicleName === v.modelName} key={v.make + v.modelName} onMouseDown={(e) => e.preventDefault()} onClick={() => { setVehicleName(v.modelName); setCategory(v.vehicleCategory); setVehicleSuggestions([]); }}><span>{v.modelName}</span><small>{v.make}</small></button>)}</div>}
          </div></label>
          <label className="r-field"><span>Vehicle Type</span><select value={category} onChange={(e) => { autoCat.current = null; setCategory(e.target.value); }} className="r-input"><option value="">Select Type</option>{CATEGORIES.map((c) => <option key={c} value={c}>{c === "Sedan/LUV" ? "Sedan / LUV" : c === "Bike" ? "Bike / Scooter" : c}</option>)}</select></label>
        </div>
        {invoiceMode === "old" && (
          <div className="r-historical-date-row">
            <label className="r-field"><span>Wash Date <b>*</b></span><input type="date" value={historicalDate} max={localToday()} onChange={(e) => setHistoricalDate(e.target.value)} className="r-input" /></label>
            <div className="r-historical-date-help"><span aria-hidden="true">ⓘ</span><p>Invoice will be created with the selected wash date.</p></div>
          </div>
        )}
        </div>
      </section>

      <section className="r-billing-block">
        <h2 className="r-billing-top-heading"><span className="r-billing-heading-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16.5 4.5 10h15l1.5 6.5v3h-3v-2H6v2H3z"/><path d="m6 10 2-4h8l2 4M7 13h.01M17 13h.01"/></svg></span><span>Services</span></h2>
        <div className="r-billing-section">
        <div className="r-billing-services">
          {items.map((it, i) => (
            <div key={i} className="r-billing-service-card">
              <div className="r-billing-service-fields">
                <select value={it.name} onChange={(e) => { const selected = e.target.value; setItems(items.map((x, j) => j === i ? { ...x, name: selected, price: catalogPrice(category, selected) === null ? "" : String(catalogPrice(category, selected)) } : x)); }} className="r-input" aria-label="Service">
                  <option value="">Select Service</option>
                  {category !== "Bike" && <optgroup label="Packages">{serviceNames(category).filter((n) => ["Silver", "Gold", "Platinum"].includes(n)).map((n) => <option key={n} value={n}>{n}</option>)}</optgroup>}
                  {category !== "Bike" && <optgroup label="Main Services">{serviceNames(category).filter((n) => !["Silver", "Gold", "Platinum"].includes(n)).map((n) => <option key={n} value={n}>{n}</option>)}</optgroup>}
                  {category === "Bike" && <optgroup label="Bike Packages">{serviceNames(category).map((n) => <option key={n} value={n}>{n}</option>)}</optgroup>}
                </select>
                <input placeholder="Price ₹" aria-label="Price" type="number" min="0" step="0.01" inputMode="decimal" value={it.price} onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} className="r-input r-price" />
                {items.length > 1 && <button type="button" className="r-billing-remove" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Remove service">×</button>}
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setItems([...items, { name: "", price: "" }])} className="r-btn r-add">+ Add Service</button>
        </div>
      </section>

      <section className="r-billing-block">
        <h2 className="r-billing-top-heading"><span className="r-billing-heading-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h4"/></svg></span><span>Payment Details</span></h2>
        <div className="r-billing-section r-billing-payment">
        <div className="r-billing-toggle">
          <button type="button" className={paymentMode === "single" ? "is-active" : ""} onClick={() => setPaymentMode("single")}>Single Payment</button>
          <button type="button" className={paymentMode === "split" ? "is-active" : ""} onClick={() => setPaymentMode("split")}>Split Payment</button>
        </div>
        {paymentMode === "single" ? <>
          <div className="r-billing-method-label">Payment Method</div>
          <div className="r-billing-methods">
            {(["CASH", "UPI", "CARD"] as const).map((m) => <button key={m} type="button" disabled={prepaid || free} className={method === m ? "is-selected" : ""} onClick={() => setMethod(m)}>{m === "CASH" ? "Cash" : m === "UPI" ? "UPI" : "Card"}</button>)}
          </div>
          <div className="r-billing-payment-fields">
            <label className="r-field"><span>Amount Received (₹)</span><input value={prepaid || free ? "0" : received} placeholder={String(total)} disabled={prepaid || free} onChange={(e) => setReceived(e.target.value)} inputMode="decimal" className="r-input" /></label>
            <label className="r-field"><span>Discount (₹)</span><input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="Enter discount" className="r-input" /></label>
          </div>
        </> : <>
          <div className="r-billing-split-methods">
            {([["Cash", cash, setCash], ["UPI", upi, setUpi], ["Card", cardPay, setCardPay]] as const).map(([label, value, setter]) => (
              <label className="r-billing-split-row" key={label}>
                <span>{label}</span>
                <input type="number" min="0" step="0.01" inputMode="decimal" value={value} onChange={(e) => setter(e.target.value)} className="r-input" placeholder="0.00" aria-label={label + " amount"} />
              </label>
            ))}
          </div>
          <div className="r-billing-payment-fields">
            <label className="r-field"><span>Amount Received (₹)</span><input value={splitTotal.toFixed(2)} readOnly className="r-input r-billing-readonly" aria-label="Total amount received" /></label>
            <label className="r-field"><span>Discount (₹)</span><input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="Enter discount" className="r-input" /></label>
          </div>
        </>}
        </div>
      </section>

      <section className="r-billing-block" aria-label="Invoice summary">
        <h2 className="r-billing-top-heading"><span className="r-billing-heading-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h9l4 4V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z"/><path d="M14 3.5V8h5M8 12h8M8 16h5"/></svg></span><span>Invoice Summary</span></h2>
        <div className="r-billing-section" style={{ padding: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 16px" }}>
            <div><div style={{ color: "var(--muted-foreground, #777)", fontSize: 12 }}>Subtotal</div><strong>₹{subtotal.toFixed(2)}</strong></div>
            <div><div style={{ color: "var(--muted-foreground, #777)", fontSize: 12 }}>Discount</div><strong>−₹{disc.toFixed(2)}</strong></div>
            <div style={{ gridColumn: "1 / -1" }}><div style={{ color: "var(--muted-foreground, #777)", fontSize: 12 }}>Payment Breakdown</div><strong style={{ fontSize: 13 }}>{paymentSummary}</strong></div>
          </div>
          <div style={{ background: "var(--surface, #fff)", borderRadius: 10, borderLeft: "4px solid #DC2626", padding: "12px 14px", marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <strong style={{ fontSize: 16 }}>Total Amount</strong>
            <strong style={{ color: "#DC2626", fontSize: 24, lineHeight: 1.2, whiteSpace: "nowrap" }}>₹{(free ? 0 : total).toFixed(2)}</strong>
          </div>
        </div>
      </section>
      <button onClick={save} disabled={pending || !!done || (!free && !prepaid && paymentMode === "split" && (splitTotal > total || splitTotal <= 0))} className="r-btn r-btn-red r-btn-block r-billing-submit" style={{ background: "#DC171F" }}>{pending ? "Saving…" : "Generate Invoice"}</button>
      {msg && <p role="status" className={msg.ok ? "r-ok" : "r-bad"} style={{ marginTop: 16 }}>{msg.text}{done && <> · <button type="button" style={{ textDecoration: "underline", background: "none", border: 0, cursor: "pointer", font: "inherit", color: "inherit" }} onClick={() => window.location.reload()}>New bill</button></>}</p>}
    </div>
  );
}
