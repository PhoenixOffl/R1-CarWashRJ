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
const safe = (value: string | number) =>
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
  const [sharing, setSharing] = useState<"mobile" | "a4" | null>(null);

  async function sharePdf(mode: "mobile" | "a4") {
    setSharing(mode);
    setMsg(null);
    try {
      const { jsPDF } = await import("jspdf");
      const isMobile = mode === "mobile";
      const width = isMobile ? 100 : 210;
      const margin = isMobile ? 7 : 12;
      const contentWidth = width - margin * 2;
      const scale = isMobile ? 1 : 1;
      const serviceLines = invoice.items.reduce((sum, item) => {
        const chars = isMobile ? 25 : 58;
        return sum + Math.max(1, Math.ceil(safe(item.serviceName).length / chars));
      }, 0);
      const height = isMobile
        ? Math.max(245, 225 + serviceLines * 7 + invoice.items.length * 4)
        : 297;
      const pdf = new jsPDF({
        unit: "mm",
        format: isMobile ? [width, height] : "a4",
        orientation: "portrait",
        compress: true,
      });
      const right = width - margin;
      const red: [number, number, number] = [215, 25, 32];
      const ink: [number, number, number] = [25, 25, 25];
      const muted: [number, number, number] = [125, 125, 125];
      const line: [number, number, number] = [229, 229, 229];
      const pale: [number, number, number] = [247, 247, 247];
      const green: [number, number, number] = [22, 128, 60];
      const gap = isMobile ? 4 : 6;
      const font = (size: number) => isMobile ? size : size;
      const card = (x: number, y: number, w: number, h: number, accent = false) => {
        pdf.setDrawColor(...line);
        pdf.setFillColor(255, 255, 255);
        pdf.roundedRect(x, y, w, h, 2.5, 2.5, "FD");
        if (accent) {
          pdf.setFillColor(...red);
          pdf.roundedRect(x, y, w, 1.3, 1, 1, "F");
        }
      };
      const label = (value: string, x: number, y: number) => {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(font(isMobile ? 6.5 : 6.5));
        pdf.setTextColor(...muted);
        pdf.text(value.toUpperCase(), x, y);
      };
      const wrapped = (value: string, maxWidth: number, size: number) => {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(size);
        return pdf.splitTextToSize(safe(value), maxWidth) as string[];
      };
      const logo = await loadLogoDataUrl();

      // Brand header
      pdf.setFillColor(...ink);
      pdf.rect(0, 0, width, 2.5, "F");
      if (logo) pdf.addImage(logo, "PNG", margin, 7, isMobile ? 13 : 17, isMobile ? 16 : 20);
      const brandX = margin + (isMobile ? 17 : 23);
      pdf.setTextColor(...red);
      pdf.setFont("helvetica", "bolditalic");
      pdf.setFontSize(isMobile ? 19 : 22);
      pdf.text("R1", brandX, 15);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isMobile ? 10 : 16);
      pdf.text("CAR WASH", brandX + (isMobile ? 13 : 15), 15);
      pdf.setTextColor(...red);
      pdf.setFontSize(isMobile ? 4.8 : 6);
      pdf.text("PREMIUM CARE  •  PERFECT FINISH", brandX + (isMobile ? 13 : 15), 20);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isMobile ? 6.5 : 7.5);
      pdf.text("9500651089", right, isMobile ? 29 : 14, { align: "right" });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(isMobile ? 5.8 : 6.5);
      pdf.text("@r1carwash_official", right, isMobile ? 34 : 19, { align: "right" });
      pdf.text("8:00 AM – 9:00 PM  |  Open Daily", right, isMobile ? 39 : 24, { align: "right" });
      let y = isMobile ? 44 : 32;
      pdf.setDrawColor(...line);
      pdf.line(margin, y, right, y);
      y += isMobile ? 7 : 7;
      label("CUSTOMER COPY", margin, y);
      pdf.setTextColor(...red);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isMobile ? 17 : 17);
      pdf.text("INVOICE", margin, y + 8);
      pdf.setTextColor(...ink);
      pdf.setFontSize(isMobile ? 7.5 : 8);
      pdf.text(safe(invoice.invoiceNumber), right, y + 1, { align: "right" });
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(...muted);
      pdf.setFontSize(isMobile ? 6.5 : 7);
      pdf.text(safe(invoice.invoiceDate), right, y + 6, { align: "right" });
      y += isMobile ? 15 : 16;

      // Customer profile
      const customerLines = wrapped(invoice.customerName, contentWidth - 10, isMobile ? 10 : 11);
      const profileHeight = isMobile ? 43 + Math.max(0, customerLines.length - 1) * 4 : 37 + Math.max(0, customerLines.length - 1) * 4;
      card(margin, y, contentWidth, profileHeight, true);
      label("R1 / BILL TO", margin + 5, y + 7);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isMobile ? 10 : 11);
      pdf.text(customerLines, margin + 5, y + 14);
      const nameBottom = y + 14 + (customerLines.length - 1) * 4;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(isMobile ? 7 : 7.5);
      pdf.setTextColor(...muted);
      pdf.text(safe(invoice.customerPhone || "Phone not provided"), margin + 5, nameBottom + 6);
      pdf.setDrawColor(...line);
      pdf.line(margin + 5, y + profileHeight - 12, right - 5, y + profileHeight - 12);
      const splitY = y + profileHeight - 6;
      label("VEHICLE", margin + 5, splitY);
      label("REG. NO.", margin + contentWidth / 2, splitY);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isMobile ? 7.5 : 8);
      pdf.text(safe(invoice.vehicleCategory), margin + 5, splitY + 4);
      pdf.text(safe(invoice.vehicleNumber || "—"), margin + contentWidth / 2, splitY + 4);
      y += profileHeight + gap;

      // Service list
      label("R1 / SERVICE DETAILS", margin, y + 3);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isMobile ? 13 : 13);
      pdf.text("Services", margin, y + 10);
      y += 15;
      for (const [index, item] of invoice.items.entries()) {
        const serviceNameLines = wrapped(item.serviceName || "Service", contentWidth - (isMobile ? 28 : 38), isMobile ? 8 : 8);
        const rowHeight = Math.max(isMobile ? 13 : 11, 7 + serviceNameLines.length * 3.8);
        pdf.setFillColor(...pale);
        pdf.setDrawColor(...line);
        pdf.roundedRect(margin, y, contentWidth, rowHeight, 2, 2, "FD");
        pdf.setTextColor(...red);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(7);
        pdf.text(String(index + 1).padStart(2, "0"), margin + 3, y + rowHeight / 2 + 1);
        pdf.setTextColor(...ink);
        pdf.setFontSize(isMobile ? 8 : 8);
        pdf.text(serviceNameLines, margin + 13, y + (rowHeight - serviceNameLines.length * 3.8) / 2 + 4);
        pdf.setTextColor(...muted);
        pdf.setFontSize(5.5);
        pdf.text("SERVICE", right - (isMobile ? 23 : 30), y + rowHeight / 2 + 1);
        pdf.setTextColor(...ink);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(isMobile ? 8 : 8);
        pdf.text(money(item.price * Math.max(1, item.quantity || 1)), right - 3, y + rowHeight / 2 + 1, { align: "right" });
        y += rowHeight + 2;
      }

      // Payment overview
      y += gap;
      const paymentHeight = isMobile ? 59 : 64;
      card(margin, y, contentWidth, paymentHeight, true);
      label("R1 / BILLING", margin + 5, y + 8);
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isMobile ? 12 : 13);
      pdf.text("Payment Overview", margin + 5, y + 15);
      const status = safe(invoice.paymentStatus).toUpperCase();
      const statusColor = status === "PAID" ? green : status === "CANCELLED" || status === "UNPAID" ? red : [148, 96, 10] as [number, number, number];
      const statusW = Math.min(isMobile ? 24 : 27, pdf.getTextWidth(status) + 6);
      pdf.setFillColor(...statusColor);
      pdf.roundedRect(right - statusW - 5, y + 5, statusW, 7, 2, 2, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(5.8);
      pdf.text(status, right - statusW / 2 - 5, y + 9.7, { align: "center" });
      const tileY = y + 20;
      const tileW = (contentWidth - 16) / 2;
      const paymentTile = (x: number, top: number, title: string, value: string, valueColor: [number, number, number] = ink) => {
        pdf.setFillColor(...pale);
        pdf.setDrawColor(...line);
        pdf.roundedRect(x, top, tileW, 12, 2, 2, "FD");
        pdf.setTextColor(...muted);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(5.8);
        pdf.text(title.toUpperCase(), x + 3, top + 4.5);
        pdf.setTextColor(...valueColor);
        pdf.setFontSize(isMobile ? 7.5 : 9);
        const val = pdf.splitTextToSize(value, tileW - 6) as string[];
        pdf.text(val[0] || "—", x + tileW - 3, top + 9, { align: "right" });
      };
      paymentTile(margin + 5, tileY, "Subtotal", money(invoice.subtotal));
      paymentTile(margin + 11 + tileW, tileY, "Discount", money(invoice.discount));
      pdf.setDrawColor(...line);
      pdf.roundedRect(margin + 5, tileY + 15, contentWidth - 10, 10, 2, 2, "D");
      pdf.setFillColor(...red);
      pdf.roundedRect(margin + 5, tileY + 15, 1.5, 10, .7, .7, "F");
      pdf.setTextColor(...ink);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.text("TOTAL AMOUNT", margin + 10, tileY + 21.5);
      pdf.setTextColor(...red);
      pdf.setFontSize(isMobile ? 10 : 12);
      pdf.text(money(invoice.grandTotal), right - 6, tileY + 22, { align: "right" });
      paymentTile(margin + 5, tileY + 28, "Payment Method", safe(invoice.paymentMethod), ink);
      paymentTile(margin + 11 + tileW, tileY + 28, "Balance Due", money(invoice.balanceDue), green);
      y += paymentHeight + gap;

      // Notes and thank-you footer
      card(margin, y, contentWidth, 15);
      pdf.setTextColor(...red);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.text("NOTE", margin + 5, y + 6);
      pdf.setTextColor(...ink);
      pdf.setFontSize(7);
      pdf.text("Please check your vehicle before leaving.", margin + 5, y + 11);
      y += 19;
      pdf.setFillColor(...ink);
      pdf.roundedRect(margin, y, contentWidth, 17, 2, 2, "F");
      pdf.setFillColor(...red);
      pdf.rect(margin + 2, y + 3, 1, 11, "F");
      pdf.rect(right - 3, y + 3, 1, 11, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isMobile ? 8 : 9);
      pdf.text("Thank you for choosing R1 Car Wash!", width / 2, y + 7, { align: "center" });
      pdf.setTextColor(...red);
      pdf.setFontSize(6);
      pdf.text("PREMIUM CARE  •  PERFECT FINISH", width / 2, y + 12, { align: "center" });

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
