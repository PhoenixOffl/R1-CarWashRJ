"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIES } from "@/lib/billing/categories";
import { serviceNames } from "@/lib/pricing/catalog";
import { expiryFromStart } from "@/lib/loyalty/rules";
import { lookupCustomerAction, registerCardAction } from "../actions";

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const today = todayIso();
interface Visit { date: string; vehicleCategory: string; serviceName: string }

export default function RegisterForm() {
  const router = useRouter();
  const [f, setF] = useState({
    customerName: "",
    customerPhone: "",
    cardNumber: "",
    vehicleNumber: "",
    vehicleCategory: "",
    registrationType: "new",
    planType: "pay_per_wash",
    prepaidServiceName: "",
    prepaidAmountPaid: "",
    startDate: today,
    expiryDate: expiryFromStart(today),
    rewardDone: false,
    notes: "",
  });
  const [visits, setVisits] = useState<Visit[]>([]);
  const [lookupStatus, setLookupStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const lookupSequence = useRef(0);

  const isExisting = f.registrationType === "existing";
  const setField = (key: keyof typeof f, value: string | boolean) =>
    setF((current) => ({ ...current, [key]: value }));
  const updateVisit = (index: number, patch: Partial<Visit>) =>
    setVisits((current) => current.map((visit, i) => i === index ? { ...visit, ...patch } : visit));

  useEffect(() => {
    if (f.customerPhone.length !== 10) {
      setLookupStatus("");
      return;
    }
    const sequence = ++lookupSequence.current;
    setLookupStatus("Looking up customer...");
    const timer = window.setTimeout(async () => {
      try {
        const result = await lookupCustomerAction(f.customerPhone);
        if (sequence !== lookupSequence.current) return;
        if (!result.ok) {
          setLookupStatus("Lookup unavailable. Enter details manually.");
          return;
        }
        if (!result.found) {
          setLookupStatus("New customer. Enter details.");
          return;
        }
        setF((current) => ({
          ...current,
          customerName: result.customerName || current.customerName,
          vehicleNumber: result.vehicleNumber || current.vehicleNumber,
          vehicleCategory: result.vehicleCategory || current.vehicleCategory,
        }));
        setLookupStatus("Existing customer found. Details filled.");
      } catch {
        if (sequence === lookupSequence.current) setLookupStatus("Lookup unavailable. Enter details manually.");
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [f.customerPhone]);

  function changeRegistrationType(value: string) {
    setF((current) => ({
      ...current,
      registrationType: value,
      ...(value === "new" ? {
        startDate: todayIso(),
        expiryDate: expiryFromStart(todayIso()),
        rewardDone: false,
      } : {}),
    }));
    if (value === "new") setVisits([]);
    setError(null);
  }

  function changeStartDate(value: string) {
    setF((current) => ({ ...current, startDate: value, expiryDate: value ? expiryFromStart(value) : "" }));
  }

  const submit = () => startTransition(async () => {
    setError(null);
    const result = await registerCardAction({
      customerName: f.customerName,
      customerPhone: f.customerPhone,
      cardNumber: f.cardNumber,
      vehicleNumber: f.vehicleNumber,
      vehicleCategory: f.vehicleCategory as (typeof CATEGORIES)[number],
      planType: f.planType as "pay_per_wash" | "prepaid",
      prepaidServiceName: f.vehicleCategory === "Bike" ? "Basic Wash" : "Wash",
      prepaidAmountPaid: f.registrationType === "existing" && f.planType === "prepaid" ? Number(f.prepaidAmountPaid) : undefined,
      registrationType: f.registrationType as "new" | "existing",
      startDate: f.startDate,
      expiryDate: f.expiryDate,
      prepaidCreditsRemaining: f.planType === "prepaid" ? Math.max(0, 5 - visits.length) : 0,
      historicalRewardRedeemed: f.rewardDone,
      historyNotes: f.notes,
      visits: visits.map((visit) => ({
        date: visit.date,
        vehicleCategory: visit.vehicleCategory as (typeof CATEGORIES)[number],
        serviceName: visit.serviceName,
      })),
    });
    if (result.ok) router.push(`/loyalty/customer/${result.cardNumber}`);
    else setError(result.error);
  });

  return (
    <div className="r-loyalty-register">
<section className="r-loyalty-section">
        <div className="r-grid2">
          <label className="r-field">
            <span>Customer Name</span>
            <input className="r-input" value={f.customerName} onChange={(e) => setField("customerName", e.target.value)} placeholder="Enter customer name" autoComplete="name" />
          </label>

          <label className="r-field">
            <span>Mobile Number</span>
            <input className="r-input" value={f.customerPhone} onChange={(e) => setField("customerPhone", e.target.value.replace(/\\D/g, "").slice(0, 10))} inputMode="numeric" maxLength={10} placeholder="10-digit mobile number" autoComplete="tel" />
            <small className="r-help" aria-live="polite">{lookupStatus || "Enter a mobile number to check existing customer details."}</small>
          </label>

          <label className="r-field">
            <span>Physical Card Number</span>
            <input className="r-input" value={f.cardNumber} onChange={(e) => setField("cardNumber", e.target.value.toUpperCase())} placeholder="Enter physical card number" />
          </label>

          <label className="r-field">
            <span>Vehicle Number</span>
            <input className="r-input" value={f.vehicleNumber} onChange={(e) => setField("vehicleNumber", e.target.value.toUpperCase())} placeholder="e.g. TN 70 AB 1234" />
          </label>

          <label className="r-field">
            <span>Vehicle Category</span>
            <select className="r-input" value={f.vehicleCategory} onChange={(e) => setField("vehicleCategory", e.target.value)}>
              <option value="">Select vehicle category</option>
              {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>

          <label className="r-field">
            <span>Registration Type</span>
            <select className="r-input" value={f.registrationType} onChange={(e) => changeRegistrationType(e.target.value)}>
              <option value="new">New physical card</option>
              <option value="existing">Existing physical card</option>
            </select>
            <small className="r-help">Existing cards can retain verified prior progress.</small>
          </label>

          <div className="r-field r-full">
            <span>Choose Loyalty Plan</span>
            <div className="r-plan-options">
              <label className={`r-plan-card ${f.planType === "pay_per_wash" ? "is-selected" : ""}`}>
                <input type="radio" name="loyalty-plan" value="pay_per_wash" checked={f.planType === "pay_per_wash"} onChange={() => setField("planType", "pay_per_wash")} />
                <span><strong>Pay Per Wash</strong><small>Pay for each wash</small></span>
              </label>
              <label className={`r-plan-card ${f.planType === "prepaid" ? "is-selected" : ""}`}>
                <input type="radio" name="loyalty-plan" value="prepaid" checked={f.planType === "prepaid"} onChange={() => setField("planType", "prepaid")} />
                <span><strong>Prepaid</strong><small>Pay for five washes</small></span>
              </label>
            </div>
          </div>

          <label className="r-field">
            <span>Start Date</span>
            <input className="r-input" type="date" value={f.startDate} disabled={!isExisting} onChange={(e) => changeStartDate(e.target.value)} />
          </label>

          <label className="r-field">
            <span>Expiry Date</span>
            <input className="r-input" type="date" value={f.expiryDate} disabled readOnly />
            <small className="r-help">Both plans are valid for six months.</small>
          </label>

          {f.planType === "prepaid" && isExisting && (
            <label className="r-field">
              <span>Original Package Amount Paid (₹)</span>
              <input className="r-input" type="number" min="0" step="0.01" value={f.prepaidAmountPaid} onChange={(e) => setField("prepaidAmountPaid", e.target.value)} placeholder="Enter verified amount paid" />
              <small className="r-help">Enter the amount actually paid for this old physical card. Do not estimate it using today’s price.</small>
            </label>
          )}

          {f.planType === "prepaid" && (
            <label className="r-field">
              <span>Prepaid Service / Package</span>
              <select className="r-input" value={f.prepaidServiceName} onChange={(e) => setField("prepaidServiceName", e.target.value)}>
                <option value="">Select the wash/package covered by this prepaid card</option>
                <option value={f.vehicleCategory === "Bike" ? "Basic Wash" : "Wash"}>{f.vehicleCategory === "Bike" ? "Basic Wash" : "Regular Wash"}</option>
              </select>
              <small className="r-help">New cards: (regular Wash price × 5) − ₹250. Existing cards: enter the verified original payment above.</small>
            </label>
          )}

          {f.planType === "prepaid" && isExisting && (
            <label className="r-field">
              <span>Prepaid Washes Remaining</span>
              <input className="r-input" type="number" value={Math.max(0, 5 - visits.length)} readOnly />
              <small className="r-help">Automatically calculated: 5 prepaid washes minus the previous washes entered below.</small>
            </label>
          )}

          {isExisting && (
            <div className="r-history r-full">
              <h3>Previous Paid Wash History</h3>
              <p className="r-help">{f.planType === "prepaid"
                ? "Add the washes already used from this prepaid package. Each entry reduces the remaining prepaid balance."
                : "Add verified previous paid washes from the physical card or business records."}</p>
              <div className="r-history-list">
                {visits.map((visit, index) => (
                  <div className="r-history-row" key={index}>
                    <label className="r-field">
                      <span>Wash Date</span>
                      <input className="r-input" type="date" min={f.startDate} max={todayIso()} value={visit.date} onChange={(e) => updateVisit(index, { date: e.target.value })} />
                    </label>
                    <label className="r-field">
                      <span>Vehicle Category</span>
                      <select className="r-input" value={visit.vehicleCategory} onChange={(e) => {
                        const category = e.target.value;
                        updateVisit(index, { vehicleCategory: category, serviceName: serviceNames(category)[0] ?? "" });
                      }}>
                        {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                      </select>
                    </label>
                    <label className="r-field">
                      <span>Service / Package</span>
                      <select className="r-input" value={visit.serviceName} onChange={(e) => updateVisit(index, { serviceName: e.target.value })}>
                        {serviceNames(visit.vehicleCategory).map((service) => <option key={service} value={service}>{service}</option>)}
                      </select>
                    </label>
                    <button type="button" className="r-btn r-btn-sm r-history-remove" onClick={() => setVisits((current) => current.filter((_, i) => i !== index))}>Remove</button>
                  </div>
                ))}
              </div>
              <div className="r-history-footer">
                <button type="button" className="r-btn r-add" disabled={visits.length >= 5 || !f.vehicleCategory} onClick={() => setVisits((current) => [...current, { date: "", vehicleCategory: f.vehicleCategory, serviceName: serviceNames(f.vehicleCategory)[0] ?? "" }])}>+ Add Historical Wash</button>
                <strong>Total Previous Washes: {visits.length}</strong>
              </div>
              <small className="r-help">Enter each previous paid wash date, vehicle category and service/package. Maximum five records.</small>
            </div>
          )}

          {isExisting && visits.length >= 5 && (
            <div className="r-history r-full">
              <label className="r-reward-check">
                <input type="checkbox" checked={f.rewardDone} onChange={(e) => setField("rewardDone", e.target.checked)} />
                <span><strong>The free sixth wash has already been redeemed</strong><small>Verify the physical card or business records before marking this reward as redeemed. This applies to both plans.</small></span>
              </label>
            </div>
          )}

          {isExisting && (
            <label className="r-field r-full">
              <span>Notes (Optional)</span>
              <textarea className="r-input r-history-notes" value={f.notes} onChange={(e) => setField("notes", e.target.value)} placeholder="Add any relevant verification notes" rows={3} />
            </label>
          )}
        </div>

        {error && <div role="alert" className="r-error">{error}</div>}
        <button type="button" onClick={submit} disabled={pending} className="r-btn r-btn-red r-btn-block r-register-submit">
          {pending ? "Registering..." : "Register Loyalty Card"}
        </button>
      </section>
    </div>
  );
}
