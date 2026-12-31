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
  vehicleName?: string;
  vehicleNumber: string;
  customerId?: number | null;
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
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const measuredWidth = node.getBoundingClientRect().width || node.offsetWidth || node.scrollWidth || node.parentElement?.getBoundingClientRect().width || document.documentElement.clientWidth;
  const width = Math.ceil(measuredWidth);
  if (!width) throw new Error("Invoice has no printable width. Please make sure the invoice is visible and try again.");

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

function escapeA4(value: unknown): string {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function a4Money(value: number): string {
  return "₹" + Math.round(Number(value) || 0).toLocaleString("en-IN");
}
function createA4InvoiceElement(invoice: PdfInvoice): { root: HTMLElement; cleanup: () => void } {
  const wrapper = document.createElement("div");
  wrapper.style.cssText = "position:fixed;left:-100000px;top:0;width:794px;background:#fff;z-index:-1";
  const root = document.createElement("article");
  root.className = "r1-a4-document";
  const rows = invoice.items.map((item, index) =>
    "<tr><td class='num'>" + (index + 1) + "</td><td>" + escapeA4(item.serviceName) +
    "</td><td class='right'>" + a4Money(item.price) + "</td><td class='center'>" +
    (item.quantity || 1) + "</td><td class='right'>" +
    a4Money(item.price * (item.quantity || 1)) + "</td></tr>"
  ).join("");
  const payments = (invoice.paymentAllocations?.length
    ? invoice.paymentAllocations
    : [{ method: invoice.paymentMethod, amount: invoice.paymentReceived }])
    .filter((item) => item.amount > 0)
    .map((item) => "<div class='a4-row'><span>" + escapeA4(item.method) + "</span><b>" + a4Money(item.amount) + "</b></div>")
    .join("");
  root.innerHTML =
    "<header class='a4-head'><div class='a4-brand'><img class='a4-logo' src='/r1-logo-cropped.png' alt='R1 logo'><div class='a4-brand-copy'><img class='a4-wordmark' src='/r1-wordmark.png' alt='R1 Car Wash'><b>PREMIUM CARE • PERFECT FINISH</b><small><span class='a4-phone'><svg viewBox='0 0 24 24' aria-hidden='true'><path d='M5 4h4l2 5-2.5 1.8a15 15 0 0 0 4.7 4.7L15 13l5 2v4c0 1.1-.9 2-2 2C10 21 3 14 3 6c0-1.1.9-2 2-2Z'/></svg>9500651089</span>　<span class='a4-instagram'><svg viewBox='0 0 24 24' aria-hidden='true'><rect x='3' y='3' width='18' height='18' rx='5'/><circle cx='12' cy='12' r='4'/><circle cx='17.5' cy='6.8' r='.8' fill='currentColor' stroke='none'/></svg>@r1carwash_official</span></small></div></div><div class='a4-address'><svg viewBox='0 0 24 24' aria-hidden='true'><path d='M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z'/><circle cx='12' cy='10' r='2.5'/></svg><span>85/2 Dinnur, Denkanikottai Road, Amman Nagar, Hosur, Tamil Nadu – 635110</span><br><span class='a4-hours'><svg viewBox='0 0 24 24' aria-hidden='true'><circle cx='12' cy='12' r='9'/><path d='M12 7v5l3.5 2'/></svg>8:00 AM – 9:00 PM　 Open Daily</span></div></header>" +
    "<section class='a4-title'><div><small>CUSTOMER COPY</small><h1>INVOICE</h1><span>SERVICE INVOICE</span></div><aside><small>INVOICE REFERENCE</small><b>" + escapeA4(invoice.invoiceNumber) + "</b><span>" + escapeA4(invoice.invoiceDate) + "</span></aside></section>" +
    "<section class='a4-grid'><div class='a4-panel'><h3>CUSTOMER DETAILS</h3><div class='a4-row'><span>Customer</span><b>" + escapeA4(invoice.customerName) + "</b></div><div class='a4-row'><span>Phone</span><b>" + escapeA4(invoice.customerPhone || "—") + "</b></div><div class='a4-row'><span>Customer ID</span><b>" + (invoice.customerId ? "CUST-" + String(invoice.customerId).padStart(4, "0") : "WALK-IN") + "</b></div></div>" +
    "<div class='a4-panel'><h3>PAYMENT DETAILS</h3><div class='a4-row'><span>Status</span><b>" + escapeA4(invoice.paymentStatus) + "</b></div>" + payments + "<div class='a4-row'><span>Vehicle</span><b>" + escapeA4([invoice.vehicleName, invoice.vehicleCategory].filter(Boolean).join(" / ")) + "</b></div><div class='a4-row'><span>Registration</span><b>" + escapeA4(invoice.vehicleNumber || "—") + "</b></div></div></section>" +
    "<section class='a4-services'><h3>SERVICE DETAILS</h3><table><thead><tr><th>#</th><th>SERVICE</th><th class='right'>RATE (₹)</th><th>QTY</th><th class='right'>AMOUNT (₹)</th></tr></thead><tbody>" + (rows || "<tr><td colspan='5'>No service items</td></tr>") + "</tbody></table></section>" +
    "<section class='a4-bottom'><div class='a4-notes'><h3>NOTES</h3><p>Please check your vehicle before leaving.</p><p>Thank you for choosing R1 Car Wash.</p></div><div class='a4-totals'><div><span>Subtotal</span><b>" + a4Money(invoice.subtotal) + "</b></div><div><span>Discount</span><b>" + a4Money(invoice.discount) + "</b></div><div class='grand'><span>Total Amount</span><b>" + a4Money(invoice.grandTotal) + "</b></div><div><span>Amount Paid</span><b>" + a4Money(invoice.paymentReceived) + "</b></div><div><span>Balance Due</span><b>" + a4Money(invoice.balanceDue) + "</b></div></div></section>" +
    "<footer class='a4-footer'><b>Thank you for choosing R1 Car Wash!</b><small>PREMIUM CARE • PERFECT FINISH</small></footer>";
  const style = document.createElement("style");
  style.textContent = "@page{size:A4 portrait;margin:12mm}\n.r1-a4-document{box-sizing:border-box;width:100%;padding:0;background:#fff;color:#171717;font:14px 'Montserrat',Arial,sans-serif;line-height:1.5}\n.r1-a4-document *{box-sizing:border-box;font-family:'Montserrat',Arial,sans-serif!important}\n.a4-head{border:0;border-bottom:3px solid #d71920;border-radius:0;padding:8px 4px 14px;break-inside:avoid;page-break-inside:avoid}\n.a4-brand{display:flex;align-items:center;gap:18px;min-height:116px}\n.a4-logo{width:112px;height:112px;object-fit:contain}\n.a4-brand-copy{flex:1;border-left:1px solid #e4e4e4;padding-left:18px;text-align:center}\n.a4-wordmark{display:block;width:100%;height:auto;max-height:76px;object-fit:contain}\n.a4-brand-copy b,.a4-brand-copy small{display:block;margin-top:7px;font-size:13px;line-height:1.4;letter-spacing:.25px}\n.a4-brand-copy b{color:#d71920;font-weight:800}\n.a4-address{border-top:1px solid #e5e5e5;margin-top:10px;padding-top:10px;color:#444;font-size:12.5px;line-height:1.7}\n.a4-title{display:flex;justify-content:space-between;align-items:flex-end;margin:20px 0 17px;break-inside:avoid;page-break-inside:avoid}\n.a4-title small,.a4-title span{font-size:12px;color:#666;letter-spacing:.45px}\n.a4-title h1{color:#d71920;font-size:38px;line-height:1.05;margin:8px 0 6px;font-weight:800}\n.a4-title aside{min-width:185px;padding:4px 0 3px 18px;border:0;border-left:1px solid #ddd;border-radius:0;text-align:right;background:transparent}\n.a4-title aside>*{display:block;margin:5px 0}\n.a4-title aside b{font-size:16px}\n.a4-grid{display:grid;grid-template-columns:1fr 1fr;gap:26px;break-inside:avoid;page-break-inside:avoid}\n.a4-panel{border:0;border-top:1px solid #d71920;border-radius:0;padding:12px 0 9px}\n.a4-panel h3,.a4-services h3,.a4-notes h3{font-size:13px;color:#d71920;letter-spacing:.55px;margin:0 0 9px;font-weight:800}\n.a4-row{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid #eee;font-size:13.5px}\n.a4-row span{color:#666}\n.a4-row b{text-align:right;font-weight:700}\n.a4-services{margin-top:18px}\n.a4-services h3{break-after:avoid;page-break-after:avoid}\n.a4-services table{width:100%;border-collapse:collapse;font-size:14px}\n.a4-services thead{display:table-header-group}\n.a4-services tr{break-inside:avoid;page-break-inside:avoid}\n.a4-services th{padding:11px 9px;background:#242424;color:white;text-align:left;font-size:12px;font-weight:700}\n.a4-services td{padding:12px 9px;border-bottom:1px solid #ddd;font-size:14px}\n.a4-services tbody tr:nth-child(even){background:#fafafa}\n.a4-services .right{text-align:right}\n.a4-services .center,.a4-services .num{text-align:center}\n.a4-bottom{display:grid;grid-template-columns:1fr 285px;gap:26px;margin-top:20px;align-items:start;break-inside:avoid;page-break-inside:avoid}\n.a4-notes{border:0;border-left:2px solid #d71920;border-radius:0;padding:5px 0 5px 13px}\n.a4-notes p{margin:8px 0;color:#444;font-size:13.5px;line-height:1.5}\n.a4-totals{border:0;border-top:1px solid #ddd;border-bottom:1px solid #ddd;border-radius:0;padding:5px 0}\n.a4-totals>div{display:flex;justify-content:space-between;padding:8px 2px;border-bottom:1px solid #eee;font-size:13.5px}\n.a4-totals .grand{padding:11px 5px;border-left:3px solid #d71920;font-size:16px;font-weight:900;background:#fff}\n.a4-totals .grand b{color:#d71920}\n.a4-footer{margin-top:20px;padding:16px;background:#202020;color:white;text-align:center;border-top:0;border-left:4px solid #d71920;border-right:4px solid #d71920;break-inside:avoid;page-break-inside:avoid}\n.a4-footer b,.a4-footer small{display:block}\n.a4-footer b{font-size:15px;font-weight:700}\n.a4-footer small{font-family:'DM Sans',sans-serif!important;color:#f2b4b6;margin-top:6px;font-size:11px;letter-spacing:.8px}\n@media print{html,body{background:#fff!important}.r1-a4-document{width:100%!important}.a4-services tr,.a4-panel,.a4-bottom,.a4-footer{break-inside:avoid;page-break-inside:avoid}}";
  style.textContent += ".r1-a4-document .a4-logo{width:160px!important;height:160px!important;flex:0 0 160px!important}.r1-a4-document .a4-brand{min-height:160px!important}.r1-a4-document .a4-services>h3{text-align:left!important}.r1-a4-document .a4-services th:first-child,.r1-a4-document .a4-services th:nth-child(4),.r1-a4-document .a4-services td:first-child,.r1-a4-document .a4-services td:nth-child(4){text-align:center!important}";
  style.textContent += ".r1-a4-document .a4-brand-copy small{display:flex!important;align-items:center;justify-content:center;gap:13px}.r1-a4-document .a4-instagram{display:inline-flex;align-items:center;gap:4px}.r1-a4-document .a4-instagram svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.8;vertical-align:middle}.r1-a4-document .a4-address>svg{display:inline-block;width:13px;height:13px;margin-right:5px;vertical-align:-2px;fill:none;stroke:#d71920;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.r1-a4-document .a4-address .a4-hours{display:inline-block;margin-top:3px}";
  style.textContent += ".r1-a4-document .a4-address .a4-hours svg{display:inline-block;width:13px;height:13px;margin-right:5px;vertical-align:-2px;fill:none;stroke:#d71920;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}";
  style.textContent += ".r1-a4-document .a4-brand-copy small{gap:15px!important}.r1-a4-document .a4-phone,.r1-a4-document .a4-instagram{display:inline-flex;align-items:center;gap:5px}.r1-a4-document .a4-phone svg,.r1-a4-document .a4-instagram svg{width:16px;height:16px;flex:0 0 16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.r1-a4-document .a4-phone svg{color:#d71920}";
  style.textContent += ".r1-a4-document .a4-address,.r1-a4-document .a4-title small,.r1-a4-document .a4-title span,.r1-a4-document .a4-row span,.r1-a4-document .a4-notes p,.r1-a4-document .a4-totals>div span,.r1-a4-document .a4-brand-copy small{color:#292929!important}.r1-a4-document .a4-title aside span{color:#292929!important}.r1-a4-document .a4-footer small{color:#d71920!important}";
  document.head.appendChild(style);
  wrapper.appendChild(root);
  document.body.appendChild(wrapper);
  return { root, cleanup: () => { wrapper.remove(); style.remove(); } };
}
async function makeInvoicePdf(mode: PdfMode, invoice: PdfInvoice): Promise<Blob> {
  if (mode === "a4") {
    const [{ toCanvas, getFontEmbedCSS }, { jsPDF }] = await Promise.all([
      import("html-to-image"),
      import("jspdf"),
    ]);
    const { root, cleanup } = createA4InvoiceElement(invoice);
    try {
      await waitForInvoiceAssets(root);
      const fontEmbedCSS = await getFontEmbedCSS(root);
      const width = 794;
      const height = Math.ceil(root.scrollHeight);
      if (!height) throw new Error("A4 invoice has no printable height");
      const canvas = await toCanvas(root, {
        backgroundColor: "#ffffff",
        pixelRatio: 2,
        cacheBust: false,
        fontEmbedCSS,
        width,
        height,
        style: {
          width: width + "px",
          height: height + "px",
          margin: "0",
          transform: "none",
          fontFamily: '"Montserrat", Arial, sans-serif',
        },
      });
      const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4", compress: true });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 28;
      const contentWidth = pageWidth - margin * 2;
      const contentHeight = pageHeight - margin * 2;
      const scale = contentWidth / canvas.width;
      const sliceHeight = Math.max(1, Math.floor(contentHeight / scale));
      const pages = Math.ceil(canvas.height / sliceHeight);
      for (let page = 0; page < pages; page += 1) {
        if (page > 0) pdf.addPage("a4", "portrait");
        const sourceY = page * sliceHeight;
        const sourceHeight = Math.min(sliceHeight, canvas.height - sourceY);
        const slice = document.createElement("canvas");
        slice.width = canvas.width;
        slice.height = sourceHeight;
        const context = slice.getContext("2d");
        if (!context) throw new Error("Could not prepare an A4 PDF page");
        context.drawImage(canvas, 0, sourceY, canvas.width, sourceHeight, 0, 0, canvas.width, sourceHeight);
        pdf.addImage(slice, "PNG", margin, margin, contentWidth, sourceHeight * scale, undefined, "FAST");
      }
      return pdf.output("blob");
    } finally {
      cleanup();
    }
  }

  const node = document.querySelector<HTMLElement>(".inv");
  if (!node) throw new Error("Invoice not found on this page");
  const [{ jsPDF }, canvas] = await Promise.all([import("jspdf"), captureInvoice(node)]);
  if (!canvas.width || !canvas.height) throw new Error("Could not capture the invoice");
  const paperWidthPt = (MOBILE_PAPER_WIDTH_MM * 72) / 25.4;
  const pageInsetPt = 6;
  const contentWidthPt = paperWidthPt - pageInsetPt * 2;
  const contentHeightPt = (canvas.height / canvas.width) * contentWidthPt;
  const paperHeightPt = contentHeightPt + pageInsetPt * 2;
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: [paperWidthPt, paperHeightPt], compress: true });
  pdf.addImage(canvas, "PNG", pageInsetPt, pageInsetPt, contentWidthPt, contentHeightPt, undefined, "FAST");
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
        const blob = await makeInvoicePdf("a4", invoice);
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
        const blob = await makeInvoicePdf(mode, invoice);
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
