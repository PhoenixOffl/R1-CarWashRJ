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
      const pdf = new jsPDF({ unit: "mm", format: "a4" });
      const left = 15;
      const right = 195;
      const width = right - left;
      const pageBottom = 282;
      let y = 17;

      const drawPageHeader = async () => {
        pdf.setFillColor(17, 17, 17);
        pdf.rect(0, 0, 210, 4, "F");
        const logo = await loadLogoDataUrl();
        if (logo) pdf.addImage(logo, "PNG", left, 10, 19.5, 23.6);
        pdf.setTextColor(20, 20, 20);
        pdf.setFont("helvetica", "bolditalic");
        pdf.setFontSize(20);
        pdf.text("R1 CAR WASH", left + 22, 17);
        pdf.setTextColor(215, 25, 32);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8);
        pdf.text("PREMIUM CARE, PERFECT FINISH", left + 22, 23);
        pdf.setTextColor(215, 25, 32);
        pdf.setFontSize(19);
        pdf.text("INVOICE", right, 17, { align: "right" });
        pdf.setTextColor(55, 55, 55);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.text(`Invoice: ${printable(invoice.invoiceNumber)}`, right, 23, { align: "right" });
        pdf.text(`Date: ${printable(invoice.invoiceDate)}`, right, 28, { align: "right" });
        pdf.setDrawColor(215, 25, 32);
        pdf.setLineWidth(0.8);
        pdf.line(left, 34, right, 34);
      };

      await drawPageHeader();
      y = 41;
      pdf.setTextColor(85, 85, 85);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.text("9500651089  |  @r1carwash_official  |  8:00 AM - 9:00 PM", left, y);
      y += 5;
      pdf.text("85/2 DINNUR, Denkanikottai Rd, Amman Nagar, Hosur, Tamil Nadu - 635 110", left, y);
      y += 10;

      const cardY = y;
      pdf.setDrawColor(225, 225, 225);
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(left, cardY, 87, 41, 2, 2, "FD");
      pdf.roundedRect(108, cardY, 87, 41, 2, 2, "FD");
      pdf.setTextColor(215, 25, 32);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.text("BILL TO", left + 4, cardY + 7);
      pdf.text("PAYMENT STATUS", 112, cardY + 7);
      pdf.setTextColor(35, 35, 35);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      const billRows = [
        ["Customer", invoice.customerName],
        ["Phone", invoice.customerPhone || "—"],
        ["Vehicle", invoice.vehicleCategory],
        ["Vehicle No.", invoice.vehicleNumber || "—"],
      ];
      billRows.forEach(([label, value], index) => {
        pdf.setFont("helvetica", "normal");
        pdf.text(label, left + 4, cardY + 14 + index * 7);
        pdf.setFont("helvetica", "bold");
        pdf.text(pdf.splitTextToSize(printable(value), 48), left + 29, cardY + 14 + index * 7);
      });
      pdf.setFont("helvetica", "normal");
      pdf.text("Pay Mode", 112, cardY + 16);
      pdf.setFont("helvetica", "bold");
      pdf.text(printable(invoice.paymentMethod), 139, cardY + 16);
      pdf.setFont("helvetica", "normal");
      pdf.text("Paid", 112, cardY + 24);
      pdf.setFont("helvetica", "bold");
      pdf.text(money(invoice.paymentReceived), 139, cardY + 24);
      const statusColor: [number, number, number] =
        invoice.paymentStatus === "PAID" ? [22, 128, 60] :
        invoice.paymentStatus === "UNPAID" || invoice.paymentStatus === "CANCELLED" ? [183, 0, 32] : [181, 107, 0];
      pdf.setFillColor(...statusColor);
      pdf.roundedRect(112, cardY + 29, 30, 7, 1, 1, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.text(printable(invoice.paymentStatus), 127, cardY + 33.7, { align: "center" });

      y = cardY + 51;
      const drawTableHeader = () => {
        pdf.setFillColor(17, 17, 17);
        pdf.rect(left, y, width, 9, "F");
        pdf.setTextColor(255, 255, 255);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8);
        pdf.text("#", left + 3, y + 6);
        pdf.text("SERVICE", left + 14, y + 6);
        pdf.text("RATE (Rs.)", 151, y + 6, { align: "right" });
        pdf.text("QTY", 165, y + 6, { align: "center" });
        pdf.text("AMOUNT (Rs.)", right - 3, y + 6, { align: "right" });
        y += 9;
      };
      drawTableHeader();

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      invoice.items.forEach((item, index) => {
        const quantity = Math.max(1, item.quantity || 1);
        const serviceLines = pdf.splitTextToSize(printable(item.serviceName), 78);
        const rowHeight = Math.max(9, serviceLines.length * 4.5 + 4);
        if (y + rowHeight > pageBottom) {
          pdf.addPage();
          y = 17;
          drawTableHeader();
        }
        pdf.setTextColor(35, 35, 35);
        pdf.text(String(index + 1), left + 3, y + 6);
        pdf.text(serviceLines, left + 14, y + 5);
        pdf.text(money(item.price), 151, y + 6, { align: "right" });
        pdf.text(String(quantity), 165, y + 6, { align: "center" });
        pdf.text(money(item.price * quantity), right - 3, y + 6, { align: "right" });
        y += rowHeight;
        pdf.setDrawColor(225, 225, 225);
        pdf.line(left, y, right, y);
      });

      y += 12;
      if (y > pageBottom - 65) {
        pdf.addPage();
        y = 20;
      }
      const summaryStartY = y;
      pdf.setTextColor(215, 25, 32);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.text("NOTES", left, summaryStartY);
      pdf.setTextColor(95, 95, 95);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.text("Please check your vehicle before leaving.", left, summaryStartY + 8);
      pdf.text("Thank you for choosing R1 Car Wash.", left, summaryStartY + 14);

      const totalLine = (label: string, value: number, bold = false, color: [number, number, number] = [45, 45, 45]) => {
        if (y > pageBottom - 34) {
          pdf.addPage();
          y = 20;
        }
        pdf.setTextColor(...color);
        pdf.setFont("helvetica", bold ? "bold" : "normal");
        pdf.setFontSize(bold ? 11 : 9);
        pdf.text(label, 112, y);
        pdf.text(money(value), right - 3, y, { align: "right" });
        y += 8;
      };
      totalLine("Subtotal", invoice.subtotal);
      totalLine("Discount", invoice.discount);
      pdf.setFillColor(17, 17, 17);
      pdf.rect(108, y - 5, 87, 13, "F");
      pdf.setFillColor(215, 25, 32);
      pdf.rect(108, y - 5, 1.5, 13, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(12);
      pdf.text("TOTAL", 113, y + 4);
      pdf.text(money(invoice.grandTotal), right - 3, y + 4, { align: "right" });
      y += 16;
      totalLine("Amount Paid", invoice.paymentReceived);
      totalLine("BALANCE DUE", invoice.balanceDue, true, [215, 25, 32]);

      if (y > pageBottom - 23) {
        pdf.addPage();
        y = 20;
      }
      y += 7;
      pdf.setFillColor(17, 17, 17);
      pdf.rect(left, y, width, 18, "F");
      pdf.setFillColor(215, 25, 32);
      pdf.rect(left, y, width, 1.2, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.text("Thank you for choosing R1 Car Wash!", 105, y + 9, { align: "center" });
      pdf.setTextColor(237, 28, 36);
      pdf.setFontSize(7);
      pdf.text("PREMIUM CARE - PERFECT FINISH", 105, y + 14, { align: "center" });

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
