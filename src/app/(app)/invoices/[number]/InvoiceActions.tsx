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
  paymentAllocations?: { method: string; amount: number }[];
  historical?: boolean;
  historicalNotes?: string;
  items: PdfItem[];
};

export default function InvoiceActions({
  number,
  canEdit,
  canCancel = canEdit,
  invoice,
}: {
  number: string;
  canEdit: boolean;
  canCancel?: boolean;
  invoice: PdfInvoice;
}) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [sharing, setSharing] = useState<"mobile" | "a4" | null>(null);
  const [preparedPdf, setPreparedPdf] = useState<{ mode: "mobile" | "a4"; file: File } | null>(null);

  async function sharePdf(mode: "mobile" | "a4") {
    setMsg(null);

    // A second, fresh tap invokes the native share sheet synchronously while
    // the browser still considers the action a user gesture.
    if (preparedPdf?.mode === mode && navigator.share && navigator.canShare?.({ files: [preparedPdf.file] })) {
      try {
        const sharePromise = navigator.share({
          files: [preparedPdf.file],
          title: "Invoice " + invoice.invoiceNumber,
          text: "R1 Car Wash invoice",
        });
        await sharePromise;
        setPreparedPdf(null);
        setMsg({ ok: true, text: "Invoice shared successfully." });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setMsg({ ok: false, text: error instanceof Error ? error.message : "Could not open the share sheet." });
      }
      return;
    }

    setSharing(mode);
    try {
      const response = await fetch(`/api/invoices/${encodeURIComponent(number)}/pdf?mode=${mode}`, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        const detail = await response.json().catch(() => null) as { error?: string; detail?: string } | null;
        throw new Error([detail?.error, detail?.detail].filter(Boolean).join(": ") || "Could not generate invoice PDF");
      }

      const blob = await response.blob();
      const filename = invoice.invoiceNumber + ".pdf";
      const file = new File([blob], filename, { type: "application/pdf" });

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        setPreparedPdf({ mode, file });
        setMsg({ ok: true, text: "PDF ready. Tap Share " + (mode === "mobile" ? "Mob" : "A4") + " again to open your share options." });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setPreparedPdf(null);
        setMsg({ ok: true, text: "PDF downloaded. Open your Downloads folder to share it." });
      }
    } catch (error) {
      console.error("Invoice PDF export failed:", error);
      setMsg({ ok: false, text: error instanceof Error ? error.message : "Could not create the PDF. Please try again." });
    } finally {
      setSharing(null);
    }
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
        <button onClick={() => window.print()} className="r-btn r-btn-red" style={actionStyle}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7zM18 11h.01"/></svg>
          Print
        </button>
        <button onClick={() => sharePdf("mobile")} disabled={sharing !== null} className="r-btn" style={{ ...actionStyle, background: "#171717", color: "#fff", borderColor: "#171717", opacity: sharing && sharing !== "mobile" ? .65 : 1 }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.2"/><path d="M10 18.5h4"/></svg>
          {sharing === "mobile" ? "Preparing..." : preparedPdf?.mode === "mobile" ? "Tap to share" : "Share Mob"}
        </button>
        <button onClick={() => sharePdf("a4")} disabled={sharing !== null} className="r-btn" style={{ ...actionStyle, background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5", opacity: sharing && sharing !== "a4" ? .65 : 1 }}>
          <svg viewBox="0 0 24 24" style={{ ...iconStyle, color: "#d71920" }} aria-hidden="true"><path d="M6 2.5h9l4 4v15H6z"/><path d="M14 2.5v5h5M8.5 13h7M8.5 16h7"/></svg>
          {sharing === "a4" ? "Preparing..." : preparedPdf?.mode === "a4" ? "Tap to share" : "Share A4"}
        </button>
        {canEdit && <Link href={`/invoices/${number}/edit`} className="r-btn" style={{ ...actionStyle, background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5" }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L20 7.4 16.6 4 4.8 15.8 4 20Z"/></svg>
          Edit
        </Link>}
        <Link href="/invoices" className="r-btn r-btn-ghost" style={{ ...actionStyle, background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5" }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg>
          All Invoices
        </Link>
        {canCancel && <button disabled={pending} className="r-btn" style={{ ...actionStyle, background: "#fff1f1", color: "#c71920", border: "1px solid #e7a0a3" }} onClick={() => {
          if (!confirm(`Cancel ${number}? The invoice is kept but marked CANCELLED, and any loyalty effect is reversed.`)) return;
          start(async () => {
            const result = await cancelInvoice(number);
            setMsg({ ok: result.ok, text: result.ok ? result.message : result.error });
          });
        }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></svg>
          Cancel Invoice
        </button>}
      </div>
      {msg && <span role="status" className={msg.ok ? "r-ok" : "r-bad"}>{msg.text}</span>}
    </div>
  );
}
