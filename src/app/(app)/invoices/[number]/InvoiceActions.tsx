"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { cancelInvoice } from "../actions";

type PdfMode = "mobile" | "a4";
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

const A4_MARGIN_PT = 28;
const CSS_PX_TO_PT = 72 / 96;
const MOBILE_PAPER_WIDTH_MM = 90;

async function waitForInvoiceAssets(node: HTMLElement) {
  // Explicitly request the exact invoice font faces before cloning the DOM.
  // Waiting for document.fonts.ready alone can finish before remote faces used
  // only by the invoice/footer have been requested.
  const fontRequests = [
    document.fonts.load('400 12px "Montserrat"', "R1 Car Wash invoice"),
    document.fonts.load('500 12px "Montserrat"', "R1 Car Wash invoice"),
    document.fonts.load('600 12px "Montserrat"', "R1 Car Wash invoice"),
    document.fonts.load('700 12px "Montserrat"', "R1 Car Wash invoice"),
    document.fonts.load('800 12px "Montserrat"', "R1 Car Wash invoice"),
    document.fonts.load('900 12px "Montserrat"', "R1 Car Wash invoice"),
    document.fonts.load('500 12px "DM Sans"', "Thank you for choosing R1 Car Wash"),
    document.fonts.load('700 14px "DM Sans"', "Thank you for choosing R1 Car Wash"),
  ];

  await Promise.race([
    Promise.all([
      document.fonts?.ready ?? Promise.resolve(),
      ...fontRequests,
      ...Array.from(node.querySelectorAll("img")).map((image) => {
        if (image.complete && image.naturalWidth > 0) return Promise.resolve();
        if (typeof image.decode === "function") return image.decode().catch(() => undefined);
        return new Promise<void>((resolve) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
        });
      }),
    ]),
    new Promise<void>((resolve) => window.setTimeout(resolve, 7000)),
  ]);
}

async function captureInvoice(node: HTMLElement): Promise<HTMLCanvasElement> {
  const [{ toCanvas, getFontEmbedCSS }] = await Promise.all([import("html-to-image")]);
  await waitForInvoiceAssets(node);

  const previousDisplay = node.style.display;
  node.style.display = "flow-root";

  try {
    // Embed the loaded Montserrat and DM Sans faces into the cloned capture.
    // This avoids Android falling back to a visually different system font.
    const fontEmbedCSS = await getFontEmbedCSS(node);
    const width = Math.ceil(node.getBoundingClientRect().width);
    const height = Math.ceil(node.scrollHeight);
    if (!width || !height) throw new Error("Invoice has no printable dimensions");

    return await toCanvas(node, {
      backgroundColor: "#ffffff",
      pixelRatio: 2,
      cacheBust: false,
      fontEmbedCSS,
      width,
      height,
      style: {
        display: "flow-root",
        margin: "0",
        width: `${width}px`,
        height: `${height}px`,
        transform: "none",
        fontFamily: '"Montserrat", Arial, sans-serif',
      },
    });
  } finally {
    node.style.display = previousDisplay;
  }
}

async function makeInvoicePdf(mode: PdfMode): Promise<Blob> {
  const node = document.querySelector<HTMLElement>(".inv");
  if (!node) throw new Error("Invoice not found on this page");

  const [{ jsPDF }, canvas] = await Promise.all([
    import("jspdf"),
    captureInvoice(node),
  ]);

  if (!canvas.width || !canvas.height) throw new Error("Could not capture the invoice");

  if (mode === "mobile") {
    const paperWidthPt = (MOBILE_PAPER_WIDTH_MM * 72) / 25.4;
    // A small white inset keeps the invoice away from the paper edges on all
    // four sides, without changing the invoice's internal layout.
    const pageInsetPt = 6;
    const contentWidthPt = paperWidthPt - pageInsetPt * 2;
    const contentHeightPt = (canvas.height / canvas.width) * contentWidthPt;
    const paperHeightPt = contentHeightPt + pageInsetPt * 2;
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "pt",
      format: [paperWidthPt, paperHeightPt],
      compress: true,
    });
    pdf.addImage(
      canvas,
      "PNG",
      pageInsetPt,
      pageInsetPt,
      contentWidthPt,
      contentHeightPt,
      undefined,
      "FAST",
    );
    return pdf.output("blob");
  }

  // A4 pagination follows real invoice section boundaries instead of
  // cutting the tall capture at fixed pixel intervals. This keeps the
  // customer profile, service cards, payment overview and footer together.
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4", compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const contentWidth = pageWidth - A4_MARGIN_PT * 2;
  const contentHeight = pageHeight - A4_MARGIN_PT * 2;
  const scale = contentWidth / canvas.width;
  const maxSourcePageHeight = Math.max(1, Math.floor(contentHeight / scale));
  const captureScale = canvas.width / Math.max(1, node.getBoundingClientRect().width);

  const sections = Array.from(node.children)
    .filter((child): child is HTMLElement => child instanceof HTMLElement)
    .map((child) => {
      const rect = child.getBoundingClientRect();
      const invoiceRect = node.getBoundingClientRect();
      return {
        top: Math.max(0, Math.floor((rect.top - invoiceRect.top) * captureScale)),
        bottom: Math.min(canvas.height, Math.ceil((rect.bottom - invoiceRect.top) * captureScale)),
      };
    })
    .filter((section) => section.bottom > section.top)
    .sort((a, b) => a.top - b.top);

  const pageRanges: { start: number; end: number }[] = [];
  let pageStart = 0;
  let pageEnd = Math.min(canvas.height, maxSourcePageHeight);

  for (const section of sections) {
    const sectionHeight = section.bottom - section.top;

    // A single exceptionally tall section may need to span pages; all normal
    // invoice sections are moved intact to the next page when they don't fit.
    if (sectionHeight > maxSourcePageHeight) {
      if (section.top > pageStart) pageRanges.push({ start: pageStart, end: section.top });
      let splitStart = section.top;
      while (section.bottom - splitStart > maxSourcePageHeight) {
        pageRanges.push({ start: splitStart, end: splitStart + maxSourcePageHeight });
        splitStart += maxSourcePageHeight;
      }
      pageStart = splitStart;
      pageEnd = Math.min(canvas.height, pageStart + maxSourcePageHeight);
      continue;
    }

    if (section.bottom > pageEnd && section.top > pageStart) {
      pageRanges.push({ start: pageStart, end: section.top });
      pageStart = section.top;
      pageEnd = Math.min(canvas.height, pageStart + maxSourcePageHeight);
    }
  }

  if (pageStart < canvas.height) pageRanges.push({ start: pageStart, end: canvas.height });

  // Guard against empty/invalid ranges and preserve a valid PDF if a browser
  // reports unexpected layout geometry.
  const validRanges = pageRanges.filter((range) => range.end > range.start);
  if (!validRanges.length) validRanges.push({ start: 0, end: canvas.height });

  for (let pageIndex = 0; pageIndex < validRanges.length; pageIndex += 1) {
    const { start: sourceY, end: sourceEnd } = validRanges[pageIndex];
    const sliceHeight = sourceEnd - sourceY;
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = sliceHeight;

    const context = slice.getContext("2d");
    if (!context) throw new Error("Could not prepare an A4 page");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, slice.width, slice.height);
    context.drawImage(
      canvas,
      0,
      sourceY,
      canvas.width,
      sliceHeight,
      0,
      0,
      canvas.width,
      sliceHeight,
    );

    if (pageIndex > 0) pdf.addPage("a4", "portrait");
    pdf.addImage(
      slice,
      "PNG",
      A4_MARGIN_PT,
      A4_MARGIN_PT,
      contentWidth,
      sliceHeight * scale,
      undefined,
      "FAST",
    );
    slice.width = 1;
    slice.height = 1;
  }

  canvas.width = 1;
  canvas.height = 1;
  return pdf.output("blob");
}

function downloadPdf(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give mobile browsers enough time to start the download before revoking it.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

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
  const [sharing, setSharing] = useState<PdfMode | null>(null);
  const [preparedPdf, setPreparedPdf] = useState<{ mode: PdfMode; file: File } | null>(null);
  const files = useRef<Partial<Record<PdfMode, File>>>({});

  async function sharePdf(mode: PdfMode) {
    setMsg(null);

    // The native share call must happen directly inside a fresh user gesture.
    // The first tap prepares the PDF; the second tap opens Android's share sheet.
    const readyFile = preparedPdf?.mode === mode ? preparedPdf.file : null;
    if (readyFile) {
      if (typeof navigator.share === "function" && navigator.canShare?.({ files: [readyFile] })) {
        try {
          await navigator.share({
            files: [readyFile],
            title: "Invoice " + invoice.invoiceNumber,
            text: "R1 Car Wash invoice",
          });
          setPreparedPdf(null);
          return;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return;
          setMsg({ ok: false, text: "Could not open the share sheet. Please try downloading the PDF." });
          return;
        }
      }

      downloadPdf(readyFile);
      setPreparedPdf(null);
      setMsg({ ok: true, text: "PDF downloaded. Open your Downloads folder to share it." });
      return;
    }

    setSharing(mode);
    try {
      let file = files.current[mode];
      if (!file) {
        const blob = await makeInvoicePdf(mode);
        file = new File([blob], invoice.invoiceNumber + ".pdf", { type: "application/pdf" });
        files.current[mode] = file;
      }

      if (typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
        setPreparedPdf({ mode, file });
        setMsg({ ok: true, text: "PDF ready. Tap Share " + (mode === "mobile" ? "Mob" : "A4") + " again to open your share options." });
      } else {
        downloadPdf(file);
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
            files.current = {};
            setPreparedPdf(null);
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
