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

  async function sharePdf(mode: "mobile" | "a4") {
    setSharing(mode);
    setMsg(null);

    try {
      const invoiceElement = document.querySelector<HTMLElement>(".inv");
      if (!invoiceElement) throw new Error("Invoice content was not found.");

      // Wait for web fonts and invoice images before capturing the real page.
      if ("fonts" in document) await document.fonts.ready;
      await Promise.all(
        Array.from(invoiceElement.querySelectorAll("img")).map(async (image) => {
          if (image.complete) return;
          try { await image.decode(); } catch { /* keep the page's existing fallback */ }
        }),
      );

      const { default: html2pdf } = await import("html2pdf.js");
      const isMobile = mode === "mobile";
      // Capture at the invoice's real rendered width, not the full browser
      // viewport. This preserves the exact responsive column widths, margins,
      // and card proportions used by the live React page.
      const viewportWidth = document.documentElement.clientWidth;
      const sourceWidth = Math.ceil(invoiceElement.getBoundingClientRect().width);
      const targetWidth = isMobile ? sourceWidth : 718;
      const sourceHeight = invoiceElement.scrollHeight;
      const mobileHeightMm = Math.max(100, Math.ceil((sourceHeight / sourceWidth) * 100) + 2);
      const fileName = `${invoice.invoiceNumber}.pdf`;

      const options = {
        filename: fileName,
        margin: isMobile ? 0 : [10, 10, 10, 10],
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: "#ffffff",
          scrollX: 0,
          scrollY: 0,
          windowWidth: isMobile ? viewportWidth : targetWidth,
          onclone: (clonedDocument: Document) => {
            const clonedInvoice = clonedDocument.querySelector<HTMLElement>(".inv");
            if (!clonedInvoice) return;
            clonedInvoice.style.width = `${targetWidth}px`;
            clonedInvoice.style.maxWidth = "none";
            clonedInvoice.style.margin = "0 auto";
            clonedInvoice.style.boxSizing = "border-box";
            clonedInvoice.style.background = "#ffffff";
            clonedInvoice.style.height = "auto";
            clonedInvoice.style.minHeight = "0";
            clonedInvoice.style.overflow = "visible";

            // Mobile PDF is one continuous receipt-style page. Keep the
            // address fully visible even when it wraps at the phone width.
            if (isMobile) {
              const header = clonedInvoice.querySelector<HTMLElement>(".inv-header");
              if (header) header.style.overflow = "visible";
              const address = clonedInvoice.querySelector<HTMLElement>(".inv-address-text");
              if (address) {
                address.style.display = "block";
                address.style.overflow = "visible";
                address.style.webkitLineClamp = "unset";
                address.style.webkitBoxOrient = "initial";
                address.style.height = "auto";
              }
            }

            clonedInvoice.querySelectorAll(".no-print, .inv-actions, .inv-action-layout").forEach((node) => {
              (node as HTMLElement).style.display = "none";
            });
          },
        },
        pagebreak: isMobile ? { mode: [] } : { mode: ["css", "legacy"], avoid: [".inv-header", ".inv-footer", ".inv-payment-overview"] },
        jsPDF: isMobile
          ? { unit: "mm", format: [100, mobileHeightMm], orientation: "portrait", compress: true }
          : { unit: "mm", format: "a4", orientation: "portrait", compress: true },
      };

      const worker = html2pdf().set(options).from(invoiceElement).toPdf();
      const blob = await worker.outputPdf("blob");
      const file = new File([blob], fileName, { type: "application/pdf" });

      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({
          files: [file],
          title: `Invoice ${invoice.invoiceNumber}`,
          text: "R1 Car Wash invoice",
        });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        setMsg({ ok: true, text: "PDF downloaded. Open your Downloads folder to share it." });
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("Invoice PDF export failed:", error);
      setMsg({ ok: false, text: "Could not create or share the PDF. Please try again." });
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
          {sharing === "mobile" ? "Preparing..." : "Share Mob"}
        </button>
        <button onClick={() => sharePdf("a4")} disabled={sharing !== null} className="r-btn" style={{ ...actionStyle, background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5", opacity: sharing && sharing !== "a4" ? .65 : 1 }}>
          <svg viewBox="0 0 24 24" style={{ ...iconStyle, color: "#d71920" }} aria-hidden="true"><path d="M6 2.5h9l4 4v15H6z"/><path d="M14 2.5v5h5M8.5 13h7M8.5 16h7"/></svg>
          {sharing === "a4" ? "Preparing..." : "Share A4"}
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
