"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { cancelInvoice } from "../actions";

type PdfItem = { serviceName: string; price: number; quantity: number };
type PdfInvoice = {
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  customerPhone: string;
  vehicleCategory: string;
  vehicleNumber: string;
  paymentMethod: string;
  paymentReceived: number;
  paymentStatus: string;
  discount: number;
  grandTotal: number;
  balanceDue: number;
  subtotal: number;
  items: PdfItem[];
};

export default function InvoiceActions({
  number,
  canEdit,
  canCancel = canEdit,
  invoice: _invoice,
}: {
  number: string;
  canEdit: boolean;
  canCancel?: boolean;
  invoice: PdfInvoice;
}) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function printInvoice(mode: "mobile" | "a4" | "print") {
    setMsg(null);
    if (mode !== "mobile") {
      window.print();
      return;
    }

    // Keep the existing invoice DOM and responsive web-view styling.
    // Only the PDF page dimensions change for the mobile-sized export.
    const style = document.createElement("style");
    style.id = "r1-mobile-pdf-print-style";
    style.textContent = `
      @page { size: 100mm 297mm; margin: 4mm; }
      @media print {
        html, body { width: 100% !important; min-width: 0 !important; }
        .r-container, .inv {
          width: 100% !important;
          max-width: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          border-radius: 0 !important;
          box-shadow: none !important;
        }
        .inv-header, .inv-customer-profile, .inv-services,
        .inv-services-panel, .inv-service-row, .inv-payment-overview,
        .inv-notes-after-payment, .inv-footer {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
        .inv-actions, .inv-action-layout, .no-print { display: none !important; }
      }
    `;
    document.head.appendChild(style);
    document.body.classList.add("inv-print-mobile");
    const cleanup = () => {
      document.body.classList.remove("inv-print-mobile");
      style.remove();
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    // Fallback for browsers that do not dispatch afterprint reliably.
    window.setTimeout(cleanup, 60000);
  }

  const actionStyle: React.CSSProperties = {
    minWidth: 0,
    minHeight: 48,
    height: 48,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: "0 8px",
    borderRadius: 12,
    fontSize: 13,
    fontWeight: 750,
    lineHeight: 1,
    whiteSpace: "nowrap",
    textDecoration: "none",
    boxSizing: "border-box",
  };
  const iconStyle: React.CSSProperties = { width: 18, height: 18, flex: "0 0 18px", stroke: "currentColor", fill: "none", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" };

  return (
    <div className="inv-action-layout" style={{ width: "100%", display: "grid", gap: 10 }}>
      <div aria-hidden="true" style={{ width: "46%", maxWidth: 280, height: 1, background: "#dedede", justifySelf: "center", margin: "0 0 8px" }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
        <button onClick={() => printInvoice("print")} className="r-btn r-btn-red" style={actionStyle}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7zM18 11h.01"/></svg>
          Print
        </button>
        <button onClick={() => printInvoice("mobile")} className="r-btn" style={{ ...actionStyle, background: "#171717", color: "#fff", borderColor: "#171717" }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.2"/><path d="M10 18.5h4"/></svg>
          Share Mob
        </button>
        <button onClick={() => printInvoice("a4")} className="r-btn" style={{ ...actionStyle, background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5" }}>
          <svg viewBox="0 0 24 24" style={{ ...iconStyle, color: "#d71920" }} aria-hidden="true"><path d="M6 2.5h9l4 4v15H6z"/><path d="M14 2.5v5h5M8.5 13h7M8.5 16h7"/></svg>
          Share A4
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
        {canEdit && <Link href={`/invoices/${number}/edit`} className="r-btn" style={{ ...actionStyle, background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5" }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L20 7.4 16.6 4 4.8 15.8 4 20Z"/></svg>
          Edit
        </Link>}
        <Link href="/invoices" className="r-btn r-btn-ghost" style={{ ...actionStyle, background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5" }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg>
          All Invoices
        </Link>
      </div>
      {canCancel && <button disabled={pending} className="r-btn" style={{ ...actionStyle, width: "100%", background: "#fff1f1", color: "#c71920", border: "1px solid #e7a0a3" }} onClick={() => {
        if (!confirm(`Cancel ${number}? The invoice is kept but marked CANCELLED, and any loyalty effect is reversed.`)) return;
        start(async () => {
          const result = await cancelInvoice(number);
          setMsg({ ok: result.ok, text: result.ok ? result.message : result.error });
        });
      }}>
        <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></svg>
        Cancel Invoice
      </button>}
      {msg && <span role="status" className={msg.ok ? "r-ok" : "r-bad"}>{msg.text}</span>}
    </div>
  );
}
