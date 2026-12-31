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

  // Capture a detached copy so the live invoice never flashes into its
  // light export appearance while Share Mob or Share A4 is being prepared.
  const width = Math.ceil(node.getBoundingClientRect().width);
  if (!width) throw new Error("Invoice has no printable width");

  const wrapper = document.createElement("div");
  wrapper.style.cssText = [
    "position:absolute!important",
    "left:-100000px!important",
    "top:0!important",
    `width:${width}px!important`,
    "height:0!important",
    "overflow:visible!important",
    "visibility:hidden!important",
    "contain:layout style!important",
    "pointer-events:none!important",
    "z-index:-1!important",
    "background:#fff!important",
  ].join(";");

  const clone = node.cloneNode(true) as HTMLElement;
  clone.style.setProperty("visibility", "visible", "important");
  clone.classList.add("inv-pdf-light");
  clone.style.setProperty("display", "flow-root", "important");
  clone.style.setProperty("width", `${width}px`, "important");
  clone.style.setProperty("max-width", `${width}px`, "important");
  clone.style.setProperty("margin", "0", "important");
  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    await waitForInvoiceAssets(clone);
    // Embed the loaded Montserrat and DM Sans faces into the detached capture.
    const fontEmbedCSS = await getFontEmbedCSS(clone);
    const height = Math.ceil(clone.scrollHeight);
    if (!height) throw new Error("Invoice has no printable height");

    return await toCanvas(clone, {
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
    wrapper.remove();
  }
}

async function captureInvoiceForA4(node: HTMLElement): Promise<HTMLCanvasElement> {
  // Render a detached copy at the same 850px desktop width used by the
  // approved invoice sheet. The live mobile invoice is never resized.
  const wrapper = document.createElement("div");
  wrapper.style.cssText = [
    "position:absolute!important",
    "left:-100000px!important",
    "top:0!important",
    "width:850px!important",
    "height:0!important",
    "overflow:visible!important",
    "visibility:hidden!important",
    "contain:layout style!important",
    "pointer-events:none!important",
    "z-index:-1!important",
    "background:#fff!important",
  ].join(";");

  const clone = node.cloneNode(true) as HTMLElement;
  clone.style.setProperty("visibility", "visible", "important");
  clone.classList.add("inv-pdf-a4");
  clone.style.setProperty("width", "850px", "important");
  clone.style.setProperty("max-width", "850px", "important");
  clone.style.setProperty("min-width", "850px", "important");
  clone.style.setProperty("margin", "0", "important");
  clone.style.setProperty("padding-bottom", "25px", "important");
  wrapper.appendChild(clone);

  const style = document.createElement("style");
  style.textContent = `
    .inv-pdf-a4 .inv-header { display:block !important; margin-top:16px !important; margin-bottom:16px !important; padding:18px 30px 14px !important; transform:translateY(-15px) !important; }
    .inv-pdf-a4 .inv-brand { display:flex !important; width:auto !important; align-items:center !important; }
    .inv-pdf-a4 .inv-logo { width:140px !important; height:169px !important; flex:0 0 140px !important; }
    .inv-pdf-a4 .inv-brand-copy { flex:1 1 auto !important; width:auto !important; min-width:0 !important; padding-left:0 !important; }
    .inv-pdf-a4 .inv-name { width:auto !important; font-size:28px !important; line-height:1.12 !important; letter-spacing:.5px !important; white-space:normal !important; }
    .inv-pdf-a4 .inv-sub { margin-top:5px !important; font-size:11px !important; letter-spacing:1.1px !important; }
    .inv-pdf-a4 .inv-company { width:auto !important; margin-top:13px !important; font-size:17px !important; line-height:1.8 !important; }
    .inv-pdf-a4 .inv-title { text-align:right !important; margin-top:0 !important; padding-top:0 !important; border-top:0 !important; }
    .inv-pdf-a4 .inv-title h2 { font-size:30px !important; margin-bottom:10px !important; }
    .inv-pdf-a4 .inv-details { grid-template-columns:1fr 1fr !important; padding:24px 35px !important; }
    .inv-pdf-a4 .inv-table-wrap { padding:0 35px !important; }
    .inv-pdf-a4 .inv-table { font-size:13px !important; }
    .inv-pdf-a4 .inv-table thead th { padding:12px 10px !important; font-size:10px !important; letter-spacing:.7px !important; }
    .inv-pdf-a4 .inv-table tbody td { padding:14px 10px !important; }
    .inv-pdf-a4 .inv-bottom { grid-template-columns:1fr 320px !important; gap:45px !important; padding:30px 35px 0 !important; }
    .inv-pdf-a4 .inv-totals { order:initial !important; }
    .inv-pdf-a4 .inv-notes { order:initial !important; }
    .inv-pdf-a4 .inv-tr.grand { font-size:19px !important; }
    .inv-pdf-a4 .inv-footer { margin-top:28px !important; padding:14px 22px !important; }
  `;
  document.head.appendChild(style);
  document.body.appendChild(wrapper);

  try {
    await waitForInvoiceAssets(clone);
    return await captureInvoice(clone);
  } finally {
    wrapper.remove();
    style.remove();
  }
}

async function makeInvoicePdf(mode: PdfMode): Promise<Blob> {
  const node = document.querySelector<HTMLElement>(".inv");
  if (!node) throw new Error("Invoice not found on this page");

  const [{ jsPDF }, canvas] = await Promise.all([
    import("jspdf"),
    mode === "a4" ? captureInvoiceForA4(node) : captureInvoice(node),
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

  // A4: preserve the invoice's readable width and paginate vertically.
  // Long invoices continue onto additional A4 pages instead of being shrunk
  // until the entire document fits on a single sheet.
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4", compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const availableWidth = pageWidth - A4_MARGIN_PT * 2;
  const availableHeight = pageHeight - A4_MARGIN_PT * 2;
  const scale = availableWidth / canvas.width;
  const pageSliceHeight = Math.max(1, Math.floor(availableHeight / scale));
  const pageCount = Math.ceil(canvas.height / pageSliceHeight);

  for (let page = 0; page < pageCount; page += 1) {
    if (page > 0) pdf.addPage("a4", "portrait");
    const sourceY = page * pageSliceHeight;
    const sourceHeight = Math.min(pageSliceHeight, canvas.height - sourceY);
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = sourceHeight;
    const context = slice.getContext("2d");
    if (!context) throw new Error("Could not prepare an A4 page");
    context.drawImage(canvas, 0, sourceY, canvas.width, sourceHeight, 0, 0, canvas.width, sourceHeight);
    pdf.addImage(
      slice,
      "PNG",
      A4_MARGIN_PT,
      A4_MARGIN_PT,
      availableWidth,
      sourceHeight * scale,
      undefined,
      "FAST",
    );
  }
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

  async function printA4() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      setMsg({ ok: false, text: "Please allow pop-ups to print the A4 invoice." });
      return;
    }
    setMsg(null);
    setSharing("a4");
    try {
      let file = files.current.a4;
      if (!file) {
        const blob = await makeInvoicePdf("a4");
        file = new File([blob], invoice.invoiceNumber + ".pdf", { type: "application/pdf" });
        files.current.a4 = file;
      }
      const url = URL.createObjectURL(file);
      printWindow.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      printWindow.close();
      setMsg({ ok: false, text: error instanceof Error ? error.message : "Could not prepare the A4 invoice for printing." });
    } finally {
      setSharing(null);
    }
  }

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
      <div className="inv-action-buttons" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
        <button onClick={printA4} disabled={sharing !== null} className="r-btn r-btn-red inv-action-print" style={actionStyle}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7zM18 11h.01"/></svg>
          Print
        </button>
        <button onClick={() => sharePdf("a4")} disabled={sharing !== null} className="r-btn inv-action-share-a4" style={{ ...actionStyle, position: "relative", overflow: "hidden", background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5", opacity: sharing && sharing !== "a4" ? .65 : 1 }}>
          {sharing !== "a4" && <svg viewBox="0 0 24 24" style={{ ...iconStyle, color: "#d71920" }} aria-hidden="true"><path d="M6 2.5h9l4 4v15H6z"/><path d="M14 2.5v5h5M8.5 13h7M8.5 16h7"/></svg>}
          <span style={{ visibility: sharing === "a4" ? "hidden" : "visible" }}>{preparedPdf?.mode === "a4" ? "Tap to share" : "Share A4"}</span>
          {sharing === "a4" && <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none" }}>Preparing...</span>}
        </button>
        <button onClick={() => sharePdf("mobile")} disabled={sharing !== null} className="r-btn inv-action-share-mobile" style={{ ...actionStyle, position: "relative", overflow: "hidden", background: "#171717", color: "#fff", borderColor: "#171717", opacity: sharing && sharing !== "mobile" ? .65 : 1 }}>
          {sharing !== "mobile" && <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.2"/><path d="M10 18.5h4"/></svg>}
          <span style={{ visibility: sharing === "mobile" ? "hidden" : "visible" }}>{preparedPdf?.mode === "mobile" ? "Tap to share" : "Share Mob"}</span>
          {sharing === "mobile" && <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none" }}>Preparing...</span>}
        </button>
        {canEdit && <Link href={`/invoices/${number}/edit`} className="r-btn inv-action-edit" style={{ ...actionStyle, background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5" }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L20 7.4 16.6 4 4.8 15.8 4 20Z"/></svg>
          Edit
        </Link>}
        <Link href="/invoices" className="r-btn r-btn-ghost inv-action-all" style={{ ...actionStyle, background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5" }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg>
          All Invoices
        </Link>
        {canCancel && <button disabled={pending} className="r-btn inv-action-cancel" style={{ ...actionStyle, background: "#fff1f1", color: "#c71920", border: "1px solid #e7a0a3" }} onClick={() => {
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
