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

  async function sharePdf(mode: "mobile" | "a4") {
    setSharing(mode);
    setMsg(null);
    try {
      const element = document.querySelector<HTMLElement>(".inv");
      if (!element) throw new Error("Invoice content is not available");

      // Load capture and PDF libraries only when the user requests an export.
      const [html2pdfModule, pdfModule] = await Promise.all([
        import("html2pdf.js"),
        import("jspdf"),
      ]);
      const html2pdf = html2pdfModule.default;
      const scale = 2;
      const worker = html2pdf()
        .set({
          html2canvas: {
            scale,
            useCORS: true,
            backgroundColor: "#ffffff",
            logging: false,
            scrollX: 0,
            scrollY: 0,
            windowWidth: Math.max(document.documentElement.clientWidth, element.scrollWidth),
            windowHeight: Math.max(document.documentElement.clientHeight, element.scrollHeight + 160),
            onclone: (clonedDocument: Document) => {
              const invoiceClone = clonedDocument.querySelector<HTMLElement>(".inv");
              if (!invoiceClone) return;

              // The live page can contain mobile/print overflow constraints.
              // Relax only the cloned capture so all invoice content is measured.
              invoiceClone.style.height = "auto";
              invoiceClone.style.minHeight = "0";
              invoiceClone.style.maxHeight = "none";
              invoiceClone.style.overflow = "visible";

              const header = invoiceClone.querySelector<HTMLElement>(".inv-header");
              if (header) {
                header.style.height = "auto";
                header.style.minHeight = "0";
                header.style.maxHeight = "none";
                header.style.overflow = "visible";
                header.style.paddingBottom = "12px";
              }

              const businessInfo = invoiceClone.querySelector<HTMLElement>(".inv-business-info");
              if (businessInfo) {
                businessInfo.style.height = "auto";
                businessInfo.style.overflow = "visible";
              }
              invoiceClone.querySelectorAll<HTMLElement>(".inv-info-line, .inv-address-text").forEach((node) => {
                node.style.height = "auto";
                node.style.minHeight = "0";
                node.style.maxHeight = "none";
                node.style.overflow = "visible";
                node.style.whiteSpace = "normal";
              });

              const footer = invoiceClone.querySelector<HTMLElement>(".inv-footer");
              if (footer) {
                footer.style.height = "auto";
                footer.style.minHeight = "48px";
                footer.style.maxHeight = "none";
                footer.style.overflow = "visible";
                footer.style.marginBottom = "12px";
                footer.style.boxSizing = "border-box";
              }
            },
          },
        })
        .from(element) as any;
      // html2pdf.js exposes toCanvas at runtime; its published TypeScript
      // declaration omits this worker method.
      const canvas = await worker.toCanvas().get("canvas") as HTMLCanvasElement;
      if (!canvas.width || !canvas.height) throw new Error("Invoice capture returned an empty image");

      const { jsPDF } = pdfModule;
      const filename = invoice.invoiceNumber + ".pdf";
      const cssWidthPx = canvas.width / scale;
      const cssHeightPx = canvas.height / scale;
      const pxToMm = 25.4 / 96;

      let pdf: InstanceType<typeof jsPDF>;
      if (mode === "mobile") {
        // One continuous receipt page: never split or reflow the captured invoice.
        const pageWidth = Math.max(80, Math.min(120, cssWidthPx * pxToMm));
        const pageHeight = Math.max(145, pageWidth * canvas.height / canvas.width);
        pdf = new jsPDF({ unit: "mm", format: [pageWidth, pageHeight], orientation: "portrait", compress: true });
        pdf.addImage(canvas.toDataURL("JPEG", 0.98), "JPEG", 0, 0, pageWidth, pageHeight, undefined, "FAST");
      } else {
        // A4 pages are made from exact slices of the same full-page capture.
        const margin = 8;
        const pageWidth = 210 - margin * 2;
        const pageHeight = 297 - margin * 2;
        const sliceHeightPx = Math.max(1, Math.floor(canvas.width * pageHeight / pageWidth));
        pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });

        let sourceY = 0;
        let pageIndex = 0;
        while (sourceY < canvas.height) {
          if (pageIndex > 0) pdf.addPage();
          const currentSliceHeight = Math.min(sliceHeightPx, canvas.height - sourceY);
          const pageCanvas = document.createElement("canvas");
          pageCanvas.width = canvas.width;
          pageCanvas.height = currentSliceHeight;
          const context = pageCanvas.getContext("2d");
          if (!context) throw new Error("Could not prepare an A4 page");
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          context.drawImage(canvas, 0, sourceY, canvas.width, currentSliceHeight, 0, 0, canvas.width, currentSliceHeight);

          const renderedHeight = currentSliceHeight * pageWidth / canvas.width;
          pdf.addImage(pageCanvas.toDataURL("JPEG", 0.98), "JPEG", margin, margin, pageWidth, renderedHeight, undefined, "FAST");
          sourceY += currentSliceHeight;
          pageIndex += 1;
        }
      }

      const blob = pdf.output("blob");
      const file = new File([blob], filename, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({
          files: [file],
          title: "Invoice " + invoice.invoiceNumber,
          text: "R1 Car Wash invoice",
        });
      } else {
        pdf.save(filename);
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
