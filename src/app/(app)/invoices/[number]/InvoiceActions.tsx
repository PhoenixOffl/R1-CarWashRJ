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

const money = (value: number) => `Rs. ${Math.round(value).toLocaleString("en-IN")}`;
const printable = (value: string | number) =>
  String(value ?? "—").replace(/[₹]/g, "Rs. ").replace(/[^\x20-\x7E]/g, " ");

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const response = await fetch("/r1-logo-cropped.png");
    if (!response.ok) return null;
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 844;
      canvas.height = 1021;
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/png");
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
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
  const [sharing, setSharing] = useState(false);

  async function sharePdf() {
    setSharing(true);
    setMsg(null);
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
      const pageWidth = 210;
      const left = 12;
      const right = 198;
      const contentWidth = right - left;
      const logo = await loadLogoDataUrl();
      const red: [number, number, number] = [215, 25, 32];
      const ink: [number, number, number] = [25, 25, 25];
      const muted: [number, number, number] = [125, 125, 125];
      const line: [number, number, number] = [229, 229, 229];
      const pale: [number, number, number] = [247, 247, 247];
      const green: [number, number, number] = [22, 128, 60];
      const moneyText = (value: number) => `Rs. ${Math.round(value).toLocaleString("en-IN")}`;
      const safe = (value: string | number) => String(value ?? "—").replace(/[₹]/g, "Rs. ").replace(/[^\\x20-\\x7E]/g, " ");
      const roundedCard = (x: number, y: number, w: number, h: number, accent = true) => {
        pdf.setDrawColor(...line);
        pdf.setFillColor(255, 255, 255);
        pdf.roundedRect(x, y, w, h, 2.5, 2.5, "FD");
        if (accent) {
          pdf.setFillColor(...red);
          pdf.roundedRect(x, y, w, 1.5, 1, 1, "F");
        }
      };
      const label = (text: string, x: number, y: number) => {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(6.5);
        pdf.setTextColor(...muted);
        pdf.text(text.toUpperCase(), x, y);
      };

      // Brand header
      pdf.setFillColor(...ink);
      pdf.rect(0, 0, pageWidth, 3, "F");
      if (logo) pdf.addImage(logo, "PNG", left, 8, 19, 22);
      pdf.setTextColor(...red);
      pdf.setFont("helvetica", "bolditalic");
      pdf.setFontSize(22);
      pdf.text("R1", 35, 17);
      pdf.setTextColor(...ink);
      pdf.setFontSize(17);
      pdf.text("CAR WASH", 48, 17);
      pdf.setTextColor(...red);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.text("PREMIUM CARE  •  PERFECT FINISH", 48, 22);
      pdf.setDrawColor(...red);
      pdf.setLineWidth(0.7);
      pdf.line(48, 25, 135, 25);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.text("9500651089", right, 14, { align: "right" });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.text("@r1carwash_official", right, 19, { align: "right" });
      pdf.text("8:00 AM – 9:00 PM  |  Open Daily", right, 24, { align: "right" });
      pdf.setDrawColor(...line);
      pdf.line(left, 32, right, 32);
      pdf.setTextColor(...muted);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.5);
      pdf.text("CUSTOMER COPY", left, 39);
      pdf.setTextColor(...red);
      pdf.setFontSize(17);
      pdf.text("INVOICE", left, 47);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.text(safe(invoice.invoiceNumber), right, 41, { align: "right" });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(...muted);
      pdf.text(safe(invoice.invoiceDate), right, 46, { align: "right" });

      // Customer and vehicle profile
      let y = 54;
      const profileHeight = 37;
      roundedCard(left, y, contentWidth, profileHeight);
      label("R1 / BILL TO", left + 5, y + 7);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.text(safe(invoice.customerName), left + 5, y + 15);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(...muted);
      pdf.text(safe(invoice.customerPhone || "Phone not provided"), left + 5, y + 21);
      pdf.setDrawColor(...line);
      pdf.line(left + 5, y + 24, right - 5, y + 24);
      const half = (contentWidth - 15) / 2;
      label("VEHICLE CATEGORY", left + 5, y + 30);
      label("REG. NO. / VEHICLE ID", left + half + 10, y + 30);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.text(safe(invoice.vehicleCategory), left + 5, y + 35);
      pdf.text(safe(invoice.vehicleNumber || "—"), left + half + 10, y + 35);

      // Service details — keep normal invoices on one A4 page.
      y += profileHeight + 6;
      label("R1 / SERVICE DETAILS", left, y + 3);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(13);
      pdf.text("Services", left, y + 10);
      const servicesTop = y + 14;
      const rows = invoice.items.length;
      const availableForServices = Math.max(28, 145 - servicesTop);
      const rowHeight = Math.max(7, Math.min(13, availableForServices / Math.max(rows, 1)));
      const serviceFont = rows > 7 ? 7 : 8;
      y = servicesTop;
      invoice.items.forEach((item, index) => {
        const h = rowHeight;
        pdf.setFillColor(...pale);
        pdf.setDrawColor(...line);
        pdf.roundedRect(left, y, contentWidth, h - 1, 2, 2, "FD");
        pdf.setTextColor(...red);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7);
        pdf.text(String(index + 1).padStart(2, "0"), left + 4, y + h / 2 + 1);
        pdf.setTextColor(...ink);
        pdf.setFontSize(serviceFont);
        pdf.text(pdf.splitTextToSize(safe(item.serviceName), 105)[0] || "Service", left + 15, y + h / 2 + 1);
        pdf.setTextColor(...muted);
        pdf.setFontSize(6);
        pdf.text("SERVICE", 139, y + h / 2 + 1);
        pdf.setTextColor(...ink);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(serviceFont);
        pdf.text(moneyText(item.price * Math.max(1, item.quantity || 1)), right - 4, y + h / 2 + 1, { align: "right" });
        y += h;
      });

      // Payment overview
      y = Math.max(y + 5, 151);
      const paymentHeight = 58;
      roundedCard(left, y, contentWidth, paymentHeight);
      label("R1 / BILLING", left + 5, y + 8);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(13);
      pdf.text("Payment Overview", left + 5, y + 15);
      const status = safe(invoice.paymentStatus).toUpperCase();
      const statusColor = status === "PAID" ? green : status === "CANCELLED" || status === "UNPAID" ? red : [148, 96, 10] as [number, number, number];
      pdf.setFillColor(statusColor[0], statusColor[1], statusColor[2]);
      pdf.roundedRect(right - 25, y + 5, 20, 7, 2, 2, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6);
      pdf.text(status, right - 15, y + 9.7, { align: "center" });

      const tileY = y + 20;
      const tileW = (contentWidth - 16) / 2;
      const paymentTile = (x: number, top: number, title: string, value: string, valueColor: [number, number, number] = ink) => {
        pdf.setFillColor(...pale);
        pdf.setDrawColor(...line);
        pdf.roundedRect(x, top, tileW, 12, 2, 2, "FD");
        pdf.setTextColor(...muted);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(5.8);
        pdf.text(title.toUpperCase(), x + 4, top + 4.5);
        pdf.setTextColor(...valueColor);
        pdf.setFontSize(9);
        pdf.text(value, x + tileW - 4, top + 8.8, { align: "right" });
      };
      paymentTile(left + 5, tileY, "Subtotal", moneyText(invoice.subtotal));
      paymentTile(left + 11 + tileW, tileY, "Discount", moneyText(invoice.discount));
      pdf.setDrawColor(...line);
      pdf.roundedRect(left + 5, tileY + 15, contentWidth - 10, 10, 2, 2, "D");
      pdf.setFillColor(...red);
      pdf.roundedRect(left + 5, tileY + 15, 1.5, 10, .7, .7, "F");
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.text("TOTAL AMOUNT", left + 11, tileY + 21.5);
      pdf.setTextColor(...red);
      pdf.setFontSize(12);
      pdf.text(moneyText(invoice.grandTotal), right - 6, tileY + 22, { align: "right" });
      paymentTile(left + 5, tileY + 28, "Payment Method", safe(invoice.paymentMethod));
      paymentTile(left + 11 + tileW, tileY + 28, "Balance Due", moneyText(invoice.balanceDue), green);

      // Notes and signature banner
      y += paymentHeight + 5;
      pdf.setDrawColor(...line);
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(left, y, contentWidth, 13, 2, 2, "FD");
      pdf.setFillColor(252, 235, 237);
      pdf.roundedRect(left + 3, y + 2, 9, 9, 2, 2, "F");
      pdf.setFillColor(...red);
      pdf.rect(left + 13.5, y + 2, .8, 9, "F");
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.text("Please check your vehicle before leaving.", left + 18, y + 6);
      pdf.setTextColor(...muted);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.5);
      pdf.text("Thank you for choosing R1 Car Wash.", left + 18, y + 10);
      y += 17;
      pdf.setFillColor(...ink);
      pdf.roundedRect(left, y, contentWidth, 16, 2, 2, "F");
      pdf.setFillColor(...red);
      pdf.rect(left + 2, y + 3, 1, 10, "F");
      pdf.rect(right - 3, y + 3, 1, 10, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.text("Thank you for choosing R1 Car Wash!", 105, y + 7, { align: "center" });
      pdf.setTextColor(...red);
      pdf.setFontSize(6);
      pdf.text("PREMIUM CARE  •  PERFECT FINISH", 105, y + 12, { align: "center" });

      const blob = pdf.output("blob");
      const file = new File([blob], `${invoice.invoiceNumber}.pdf`, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({
          files: [file],
          title: `Invoice ${invoice.invoiceNumber}`,
          text: "R1 Car Wash invoice",
        });
      } else {
        pdf.save(`${invoice.invoiceNumber}.pdf`);
        setMsg({ ok: true, text: "PDF downloaded. Open your Downloads folder to share it." });
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setMsg({ ok: false, text: "Could not create or share the PDF. Please try again." });
    } finally {
      setSharing(false);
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
    padding: "0 10px",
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
      <div style={{ display: "grid", gridTemplateColumns: canEdit ? "repeat(3, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))", gap: 9 }}>
        <button onClick={() => window.print()} className="r-btn r-btn-red" style={actionStyle}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7zM18 11h.01"/></svg>
          Print
        </button>
        <button onClick={sharePdf} disabled={sharing} className="r-btn" style={{ ...actionStyle, background: "#171717", color: "#fff", borderColor: "#171717" }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.6 6.6-4.2M8.7 13.4l6.6 4.2"/></svg>
          {sharing ? "Preparing..." : "Share"}
        </button>
        {canEdit && <Link href={`/invoices/${number}/edit`} className="r-btn" style={{ ...actionStyle, background: "#f0f0f0", color: "#171717", borderColor: "#e5e5e5" }}>
          <svg viewBox="0 0 24 24" style={iconStyle} aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L20 7.4 16.6 4 4.8 15.8 4 20Z"/></svg>
          Edit
        </Link>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: canCancel ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)", gap: 9 }}>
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
