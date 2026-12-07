"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { cancelInvoice } from "../actions";

type PdfItem = { serviceName: string; price: number };
type PdfInvoice = {
  invoiceNumber: string; invoiceDate: string; customerName: string; customerPhone: string;
  vehicleCategory: string; vehicleNumber: string; paymentMethod: string; paymentReceived: number;
  paymentStatus: string; discount: number; grandTotal: number; balanceDue: number;
  subtotal: number; items: PdfItem[];
};

function safe(value: string | number) {
  return String(value ?? "—").replace(/[₹]/g, "Rs. ").replace(/[^\x20-\x7E]/g, " ");
}

export default function InvoiceActions({ number, canEdit, invoice }: { number: string; canEdit: boolean; invoice: PdfInvoice }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [sharing, setSharing] = useState(false);

  async function sharePdf() {
    setSharing(true);
    setMsg(null);
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "mm", format: "a4" });
      const left = 15, right = 195;
      let y = 18;
      const line = (label: string, value: string | number) => {
        pdf.setFont("helvetica", "normal"); pdf.setFontSize(10);
        pdf.text(safe(label), left, y);
        pdf.setFont("helvetica", "bold");
        const text = safe(value);
        const lines = pdf.splitTextToSize(text, 112);
        pdf.text(lines, right, y, { align: "right" });
        y += Math.max(7, lines.length * 5);
      };
      pdf.setFillColor(18, 18, 18); pdf.rect(0, 0, 210, 4, "F");
      pdf.setTextColor(205, 25, 38); pdf.setFont("helvetica", "bolditalic"); pdf.setFontSize(22); pdf.text("R1 CAR WASH", left, y);
      pdf.setTextColor(25, 25, 25); pdf.setFont("helvetica", "bold"); pdf.setFontSize(16); pdf.text("INVOICE", right, y, { align: "right" });
      y += 6; pdf.setTextColor(205, 25, 38); pdf.setFontSize(8); pdf.text("PREMIUM CARE - PERFECT FINISH", left, y);
      y += 7; pdf.setDrawColor(205, 25, 38); pdf.setLineWidth(0.8); pdf.line(left, y, right, y); y += 8;
      pdf.setTextColor(70, 70, 70); pdf.setFontSize(8); pdf.setFont("helvetica", "normal");
      pdf.text("9500651089  |  @r1carwash_official  |  8:00 AM - 9:00 PM", left, y); y += 5;
      pdf.text("85/2 DINNUR, Denkanikottai Rd, Amman Nagar, Hosur, Tamil Nadu - 635 110", left, y); y += 10;
      pdf.setFillColor(247,247,247); pdf.roundedRect(left,y,87,39,2,2,"F"); pdf.roundedRect(108,y,87,39,2,2,"F");
      pdf.setTextColor(205,25,38); pdf.setFont("helvetica","bold"); pdf.setFontSize(9); pdf.text("BILL TO",left+4,y+7); pdf.text("PAYMENT STATUS",112,y+7);
      pdf.setTextColor(30,30,30); pdf.setFont("helvetica","normal"); pdf.setFontSize(8);
      pdf.text(pdf.splitTextToSize("Customer: "+safe(invoice.customerName),78),left+4,y+14);
      pdf.text(pdf.splitTextToSize("Phone: "+safe(invoice.customerPhone),78),left+4,y+20);
      pdf.text(pdf.splitTextToSize("Vehicle: "+safe(invoice.vehicleCategory),78),left+4,y+26);
      pdf.text(pdf.splitTextToSize("Vehicle No: "+safe(invoice.vehicleNumber),78),left+4,y+32);
      pdf.text("Mode: "+safe(invoice.paymentMethod),112,y+15);
      pdf.text("Paid: "+safe(invoice.paymentReceived),112,y+22);
      pdf.setFont("helvetica","bold"); pdf.text(safe(invoice.paymentStatus),112,y+31);
      y += 48; pdf.setTextColor(30,30,30); pdf.setFillColor(18,18,18); pdf.rect(left,y,180,9,"F");
      pdf.setTextColor(255,255,255); pdf.setFontSize(8); pdf.text("#",left+3,y+6); pdf.text("SERVICE",left+15,y+6); pdf.text("RATE",right-35,y+6,{align:"right"}); pdf.text("AMOUNT",right-3,y+6,{align:"right"}); y += 9;
      pdf.setTextColor(35,35,35); pdf.setFont("helvetica","normal");
      invoice.items.forEach((item,index) => {
        if (y > 255) { pdf.addPage(); y = 20; }
        const serviceLines = pdf.splitTextToSize(safe(item.serviceName), 105);
        pdf.text(String(index+1),left+3,y+6); pdf.text(serviceLines,left+15,y+6);
        pdf.text("Rs. "+Math.round(item.price),right-35,y+6,{align:"right"});
        pdf.text("Rs. "+Math.round(item.price),right-3,y+6,{align:"right"});
        y += Math.max(9,serviceLines.length*5); pdf.setDrawColor(225,225,225); pdf.line(left,y,right,y);
      });
      y += 10;
      const totalLine = (label:string,value:number,bold=false,color:[number,number,number]=[35,35,35]) => {
        if(y>270){pdf.addPage();y=20;}
        pdf.setTextColor(...color);pdf.setFont("helvetica",bold?"bold":"normal");pdf.setFontSize(bold?13:10);
        pdf.text(label,left,y);pdf.text("Rs. "+Math.round(value),right,y,{align:"right"});y+=9;
      };
      totalLine("Subtotal",invoice.subtotal); totalLine("Discount",invoice.discount);
      pdf.setFillColor(18,18,18);pdf.rect(left,y-5,180,13,"F");pdf.setTextColor(255,255,255);pdf.setFont("helvetica","bold");pdf.setFontSize(13);pdf.text("TOTAL",left+4,y+4);pdf.text("Rs. "+Math.round(invoice.grandTotal),right-4,y+4,{align:"right"});y+=17;
      totalLine("Amount Paid",invoice.paymentReceived);totalLine("BALANCE DUE",invoice.balanceDue,true,[205,25,38]);
      y+=8;pdf.setFillColor(18,18,18);pdf.rect(left,y,180,18,"F");pdf.setDrawColor(205,25,38);pdf.setLineWidth(1);pdf.line(left,y,left+180,y);
      pdf.setTextColor(255,255,255);pdf.setFont("helvetica","bold");pdf.setFontSize(11);pdf.text("Thank you for choosing R1 Car Wash!",105,y+8,{align:"center"});
      pdf.setTextColor(205,25,38);pdf.setFontSize(8);pdf.text("PREMIUM CARE - PERFECT FINISH",105,y+14,{align:"center"});
      const blob = pdf.output("blob");
      const file = new File([blob], `${invoice.invoiceNumber}.pdf`, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], title: `Invoice ${invoice.invoiceNumber}`, text: "R1 Car Wash invoice" });
      } else {
        pdf.save(`${invoice.invoiceNumber}.pdf`);
        setMsg({ok:true,text:"PDF downloaded. Open your Downloads folder to share it."});
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setMsg({ok:false,text:"Could not create or share the PDF. Please try again."});
    } finally { setSharing(false); }
  }

  return (
    <>
      <button onClick={() => window.print()} className="r-btn r-btn-red">Print Invoice</button>
      <button onClick={sharePdf} disabled={sharing} className="r-btn">{sharing ? "Preparing PDF..." : "Share as PDF"}</button>
      <Link href="/invoices" className="r-btn r-btn-ghost">All invoices</Link>
      {canEdit && <>
        <Link href={`/invoices/${number}/edit`} className="r-btn">Edit</Link>
        <button disabled={pending} className="r-btn r-btn-red" onClick={() => {
          if (!confirm(`Cancel ${number}? The invoice is kept but marked CANCELLED, and any loyalty effect is reversed.`)) return;
          start(async () => { const r = await cancelInvoice(number); setMsg({ ok: r.ok, text: r.ok ? r.message : r.error }); });
        }}>Cancel invoice</button></>}
      {msg && <span role="status" className={msg.ok ? "r-ok" : "r-bad"}>{msg.text}</span>}
    </>
  );
}
