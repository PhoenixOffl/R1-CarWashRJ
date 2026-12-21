"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIES } from "@/lib/billing/categories";

import { submitBill } from "./actions";

interface Indicator { cardNumber: string; plan: "pay_per_wash" | "prepaid"; paidVisits: number; creditsRemaining: number; next: "paid" | "prepaid" | "free" }
interface Item { name: string; price: string }

export default function BillForm({ billToken, prices }: { billToken: string; prices: Record<string, Record<string, number>> }) {
  const catalogPrice = (c: string, n: string): number | null => prices[c]?.[n] ?? null;
  const serviceNames = (c: string) => Object.keys(prices[c] ?? {});
  const router = useRouter();
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const [plate, setPlate] = useState(""); const [category, setCategory] = useState<string>("");
  const [items, setItems] = useState<Item[]>([{ name: "", price: "" }]);
  const [discount, setDiscount] = useState(""); const [received, setReceived] = useState("");
  const [method, setMethod] = useState("CASH");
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

  // Flask pre-fills the received amount with the current total whenever services or discount change.
  useEffect(() => { if (!free && !prepaid) setReceived(total.toFixed(2)); }, [total, free, prepaid]);

  // Customer autofill + indicator. The indicator is recomputed from the server on every change,
  // so it can never be stale: no active card means nothing is shown.
  useEffect(() => {
    const id = setTimeout(async () => {
      try {
        const q = new URLSearchParams({ phone, category, plate });
        const r = await fetch(`/api/billing-lookup?${q}`, { cache: "no-store" });
        if (!r.ok) { setIndicator(null); return; }
        const d = await r.json();
        setIndicator(d.indicator ?? null);
        if (d.customer) {
          setName((n) => n || d.customer.name);
          if (d.customer.vehicleNumber && (!plate || plate === autoPlate.current)) { autoPlate.current = d.customer.vehicleNumber; setPlate(d.customer.vehicleNumber); }
          if (d.customer.vehicleCategory && (CATEGORIES as readonly string[]).includes(d.customer.vehicleCategory) && (!category || category === autoCat.current) && d.customer.vehicleCategory !== category) { autoCat.current = d.customer.vehicleCategory; setCategory(d.customer.vehicleCategory); }
        }
      } catch { setIndicator(null); }
    }, 250);
    return () => clearTimeout(id);
  }, [phone, category, plate]);

  function save() {
    setMsg(null);
    start(async () => {
      const res = await submitBill({
        customerName: name, customerPhone: phone, vehicleNumber: plate, vehicleCategory: category as (typeof CATEGORIES)[number],
        items: items.filter((i) => i.name.trim()).map((i) => ({ name: i.name, price: i.price === "" ? null : parseFloat(i.price) })),
        discount: parseFloat(discount) || 0, paymentReceived: prepaid || free ? 0 : paymentMode === "split" ? splitTotal : (received === "" ? total : parseFloat(received) || 0),
        paymentMethod: prepaid ? "PREPAID" : free ? "LOYALTY REWARD" : method, payments: paymentMode === "split" && !prepaid && !free ? payments : undefined, billToken,
      });
      if (res.ok) { router.push(`/invoices/${encodeURIComponent(res.result.invoiceNumber)}`); }
      else setMsg({ ok: false, text: res.error });
    });
  }

  return (
    <div className="r-narrow r-billing-studio" style={{ margin: "0 auto" }}>
      {indicator && (
        <div className="r-notice">
          <span data-testid="lc-indicator" className="lc-badge" style={{ marginLeft: 0, marginRight: 8 }}>LC</span>
          Card {indicator.cardNumber}: {free ? "this wash is FREE (6th wash)" : prepaid ? `1 prepaid credit will be used (${indicator.creditsRemaining} left)` : `${indicator.paidVisits} of 5 paid washes. Pay in full to count this wash`}
        </div>)}
      <section className="r-billing-block">
        <h2 className="r-billing-top-heading" style={{ margin: "0 0 10px", padding: "0 2px", color: "#171717", fontSize: "17px", lineHeight: 1.3, fontWeight: 850 }}>01 — Customer Details</h2>
        <div className="r-billing-section">
        <label className="r-field"><span>Customer Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter customer name" className="r-input" /></label>
        <label className="r-field"><span>Customer Phone</span><input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\\D/g, "").slice(0, 10))} inputMode="numeric" placeholder="Enter phone number" className="r-input" /></label>
        <div className="r-billing-vehicle-grid">
          <label className="r-field"><span>Vehicle Number</span><input value={plate} onChange={(e) => { autoPlate.current = null; setPlate(e.target.value.toUpperCase()); }} placeholder="Example: TN 70 AB 1234" autoCapitalize="characters" spellCheck={false} autoComplete="off" className="r-input" /></label>
          <label className="r-field"><span>Category</span><select value={category} onChange={(e) => { autoCat.current = null; setCategory(e.target.value); }} className="r-input"><option value="">Select Category</option>{CATEGORIES.map((c) => <option key={c} value={c}>{c === "Sedan/LUV" ? "Sedan / LUV" : c}</option>)}</select></label>
        </div>
        </div>
      </section>

      <section className="r-billing-block">
        <h2 className="r-billing-top-heading">02 — Services</h2>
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
        <h2 className="r-billing-top-heading">03 — Payment Details</h2>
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
            <label className="r-field"><span>Discount (₹)</span><input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="Enter discount amount" className="r-input" /></label>
            <label className="r-field"><span>Amount Received (₹)</span><input value={prepaid || free ? "0" : received} placeholder={String(total)} disabled={prepaid || free} onChange={(e) => setReceived(e.target.value)} inputMode="decimal" className="r-input" /></label>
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
            <label className="r-field"><span>Discount (₹)</span><input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="Enter discount" className="r-input" /></label>
            <div className="r-billing-total-received"><span>Total Received</span><strong>₹{splitTotal.toFixed(2)}</strong></div>
          </div>
        </>}
        </div>
      </section>

      <section className="r-billing-block">
        <div className="r-billing-summary">
        <h2 className="r-billing-top-heading">04 — Invoice Summary</h2>
        <span className="r-billing-summary-label">TOTAL AMOUNT</span>
        <strong>₹{(free ? 0 : total).toFixed(2)}</strong>
        </div>
      </section>
      <button onClick={save} disabled={pending || !!done || (!free && !prepaid && paymentMode === "split" && (splitTotal > total || splitTotal <= 0))} className="r-btn r-btn-red r-btn-block r-billing-submit">{pending ? "Saving…" : "Generate Invoice"}</button>
      {msg && <p role="status" className={msg.ok ? "r-ok" : "r-bad"} style={{ marginTop: 16 }}>{msg.text}{done && <> · <button type="button" style={{ textDecoration: "underline", background: "none", border: 0, cursor: "pointer", font: "inherit", color: "inherit" }} onClick={() => window.location.reload()}>New bill</button></>}</p>}
    </div>
  );
}
