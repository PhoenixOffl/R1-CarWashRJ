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
      const { jsPDF } = await import("jspdf");
      const mobile = mode === "mobile";
      const width = mobile ? 100 : 210;
      const margin = mobile ? 7 : 15;
      const right = width - margin;
      const inner = width - margin * 2;
      const filename = invoice.invoiceNumber + ".pdf";
      const mobilePageHeight = 280 + invoice.items.reduce((total, item) => total + 14 + Math.max(0, Math.ceil(item.serviceName.length / 28) - 1) * 4, 0);
      const pdf = new jsPDF({ unit: "mm", format: mobile ? [width, mobilePageHeight] : "a4", orientation: "portrait", compress: true });
      const ink: [number,number,number] = [20,20,20];
      const red: [number,number,number] = [215,25,32];
      const grey: [number,number,number] = [110,110,110];
      const pale: [number,number,number] = [248,248,248];
      const green: [number,number,number] = [22,128,60];
      const stroke: [number,number,number] = [226,226,226];
      const money = (n:number) => "Rs. " + Math.round(n).toLocaleString("en-IN");
      const clean = (s:string|number|null|undefined) => String(s ?? "—").replace(/[₹]/g,"Rs. ").replace(/[^\x20-\x7E]/g," ");
      let y = 0;
      const t = (s:string,x:number,top:number,size=7,color: [number,number,number]=ink,bold=false,align:"left"|"center"|"right"="left") => {
        pdf.setFont("helvetica",bold?"bold":"normal"); pdf.setFontSize(size); pdf.setTextColor(...color); pdf.text(s,x,top,{align});
      };
      const lab = (s:string,x:number,top:number,size=mobile?5:6) => t(s.toUpperCase(),x,top,size,grey,true);
      const labRight = (s:string,x:number,top:number,size=mobile?5:6) => t(s.toUpperCase(),x,top,size,grey,true,"right");
      const box = (x:number,top:number,w:number,h:number,fill: [number,number,number]=[255,255,255]) => {
        pdf.setDrawColor(...stroke); pdf.setFillColor(...fill); pdf.roundedRect(x,top,w,h,2,2,"FD");
      };
      const wrap = (s:string,w:number,size:number) => { pdf.setFont("helvetica","normal"); pdf.setFontSize(size); return pdf.splitTextToSize(clean(s),w) as string[]; };
      const line = (top:number,color: [number,number,number]=stroke) => { pdf.setDrawColor(...color); pdf.setLineWidth(.25); pdf.line(margin,top,right,top); };
      const [logo,wordmark] = await Promise.all(["/r1-logo-cropped.png","/r1-wordmark.png"].map(async path => {
        try { const r=await fetch(path); if(!r.ok)return null; const b=await r.blob(); return await new Promise<string|null>(resolve=>{const fr=new FileReader();fr.onload=()=>resolve(typeof fr.result==="string"?fr.result:null);fr.onerror=()=>resolve(null);fr.readAsDataURL(b);}); } catch{return null;}
      }));

      // R1 brand header, invoice reference and business details.
      pdf.setFillColor(...ink); pdf.rect(0,0,width,2.2,"F");
      if(logo){try{pdf.addImage(logo,"PNG",margin,7,mobile?13:17,mobile?13:17);}catch{}}
      const brandX=margin+(mobile?16:21);
      if(wordmark){try{pdf.addImage(wordmark,"PNG",brandX,8,mobile?35:53,mobile?5.3:8.1);}catch{t("R1 CAR WASH",brandX,15,mobile?12:17,ink,true);}}
      else t("R1 CAR WASH",brandX,15,mobile?12:17,ink,true);
      t("PREMIUM CARE • PERFECT FINISH",brandX,mobile?20:23,mobile?5:6,red,true);
      y=mobile?28:32;
      lab("9500651089  |  @r1carwash_official",margin,y);
      y+=mobile?4:5;
      wrap("85/2 Dinnur, Denkanikottai Road, Amman Nagar, Hosur, Tamil Nadu – 635110",inner,mobile?6:7).forEach((s:string)=>{t(s,margin,y,mobile?6:7,grey);y+=mobile?3.2:3.8;});
      t("8:00 AM – 9:00 PM  |  OPEN DAILY",margin,y+1,mobile?5:6,grey,true);
      y+=mobile?9:11; line(y,red); y+=mobile?6:8;
      lab("CUSTOMER COPY",margin,y,mobile?5.5:6.5); y+=mobile?6:7;
      t("INVOICE",margin,y+4,mobile?18:24,red,true);
      labRight("INVOICE REFERENCE",right,y-1,mobile?4.5:5.5);
      t(clean(invoice.invoiceNumber),right,y+(mobile?4:5),mobile?6.5:8,ink,true,"right");
      t(clean(invoice.invoiceDate),right,y+(mobile?9:11),mobile?5.5:7,grey,false,"right");
      y+=mobile?18:22;

      // Customer profile and vehicle details.
      box(margin,y,inner,mobile?35:39);
      lab("R1 / BILL TO",margin+3,y+5);
      t("CUSTOMER PROFILE",margin+3,y+11,mobile?7:8.5,ink,true);
      labRight("VEHICLE DETAILS",right-3,y+11,mobile?4.5:5.5);
      line(y+14);
      const gap=3, col=(inner-gap)/2;
      const fields=[["CUSTOMER",invoice.customerName],["PHONE",invoice.customerPhone||"Phone number unavailable"],["VEHICLE",invoice.vehicleCategory],["REG NO.",invoice.vehicleNumber||"—"]];
      fields.forEach(([name,value],i)=>{
        const x=margin+3+(i%2)*(col+gap), top=y+(mobile?21:23)+Math.floor(i/2)*(mobile?7:8);
        t(name+":",x,top,mobile?4.7:5.8,grey);
        const lines=wrap(value,col-(mobile?17:23),mobile?5.2:6.3);
        t(lines[0]||"—",x+(mobile?17:23),top,mobile?5.2:6.3,ink,true);
      });
      y+=mobile?40:45;

      // Service list.
      lab("R1 / SERVICE DETAILS",margin,y); y+=mobile?5:7;
      t("Services",margin,y,mobile?11:14,ink,true); y+=mobile?6:8;
      pdf.setFillColor(...ink); pdf.roundedRect(margin,y,inner,mobile?8:9,1.5,1.5,"F");
      t("SERVICE",margin+3,y+(mobile?5.3:6),mobile?5:6,[255,255,255],true);
      t("PRICE",right-3,y+(mobile?5.3:6),mobile?5:6,[255,255,255],true,"right");
      y+=mobile?8:9;
      invoice.items.forEach((item,i)=>{
        const fs=mobile?6.2:7.5, lines=wrap(item.serviceName,inner-(mobile?27:38),fs);
        const h=Math.max(mobile?12:14,lines.length*(mobile?3.3:4)+6);
        box(margin,y,inner,h,i%2?pale:[255,255,255]);
        t(String(i+1)+".",margin+3,y+(mobile?7:8),mobile?5.2:6.5,grey,true);
        lines.forEach((s:string,j)=>t(s,margin+(mobile?9:12),y+(mobile?6.5:7.5)+j*(mobile?3.3:4),fs,ink,true));
        t(money(item.price*Math.max(1,item.quantity||1)),right-3,y+(mobile?7:8),mobile?5.8:7.2,ink,true,"right");
        y+=h+1.2;
      });
      y+=mobile?3:4;

      // Payment overview and settlement.
      lab("R1 / BILLING",margin,y); y+=mobile?5:7;
      t("Payment Overview",margin,y,mobile?11:14,ink,true);
      const status=invoice.paymentStatus, statusColor: [number,number,number]=status==="PAID"?green:(status==="UNPAID"||status==="CANCELLED")?red:[181,107,0];
      const sw=mobile?29:36; pdf.setFillColor(...statusColor); pdf.roundedRect(right-sw,y-4,sw,mobile?6:7,1.5,1.5,"F");
      t(status,right-sw/2,y,mobile?4.5:5.4,[255,255,255],true,"center");
      y+=mobile?6:8;
      const half=(inner-3)/2;
      box(margin,y,half,mobile?16:19,pale); box(margin+half+3,y,half,mobile?16:19,pale);
      lab("SUBTOTAL",margin+3,y+5); t(money(invoice.subtotal),margin+3,y+12,mobile?7:9,ink,true);
      lab("DISCOUNT",margin+half+6,y+5); t(money(invoice.discount),margin+half+6,y+12,mobile?7:9,invoice.discount>0?red:ink,true);
      y+=mobile?19:22;
      pdf.setFillColor(...ink); pdf.roundedRect(margin,y,inner,mobile?16:19,1.5,1.5,"F");
      pdf.setFillColor(...red); pdf.rect(margin,y,1.3,mobile?16:19,"F");
      lab("TOTAL AMOUNT",margin+4,y+(mobile?5:6),mobile?4.8:5.8);
      t(money(invoice.grandTotal),right-4,y+(mobile?12:14),mobile?11:14,[255,255,255],true,"right");
      y+=mobile?20:24;
      if(invoice.paymentAllocations&&invoice.paymentAllocations.length>1&&status!=="CANCELLED"){
        invoice.paymentAllocations.forEach(p=>{t(clean(p.method)+"  •  "+money(p.amount),margin+2,y+4,mobile?6:7,green,true);y+=mobile?6:7;}); y+=2;
      } else {
        box(margin,y,inner,mobile?18:21,[248,252,249]);
        lab("PAYMENT METHOD",margin+3,y+5); t(clean(invoice.paymentMethod),margin+3,y+12,mobile?6:7.5,ink,true);
        labRight("BALANCE DUE",right-3,y+5,mobile?4.8:5.8); t(money(invoice.balanceDue),right-3,y+12,mobile?6:7.5,invoice.balanceDue>0?red:green,true,"right");
        y+=mobile?22:25;
      }
      if(status==="CANCELLED"){box(margin,y,inner,13,[255,241,241]);t("INVOICE CANCELLED — THIS INVOICE IS NO LONGER VALID.",margin+3,y+8,mobile?5:6.3,red,true);y+=16;}

      // Notes and signature-style footer.
      box(margin,y,inner,mobile?19:22,pale);
      lab(invoice.historical?"HISTORICAL NOTES":"R1 / NOTE",margin+3,y+5);
      const note=invoice.historical?(invoice.historicalNotes||"No additional notes recorded."):"Please check your vehicle before leaving. Thank you for choosing R1 Car Wash.";
      wrap(note,inner-6,mobile?5.5:6.5).slice(0,3).forEach((s:string,i)=>t(s,margin+3,y+11+i*(mobile?3:3.5),mobile?5.5:6.5));
      y+=mobile?23:27;
      pdf.setFillColor(...ink); pdf.roundedRect(margin,y,inner,mobile?17:20,2,2,"F");
      pdf.setFillColor(...red); pdf.rect(margin+2,y+3,1.1,mobile?11:14,"F"); pdf.rect(right-3.1,y+3,1.1,mobile?11:14,"F");
      t(invoice.historical?"Historical service record":"Thank you for choosing R1 Car Wash!",width/2,y+(mobile?8:9),mobile?6.8:8.5,[255,255,255],true,"center");
      t("PREMIUM CARE • PERFECT FINISH",width/2,y+(mobile?13:15),mobile?4.7:5.5,red,true,"center");
      y+=mobile?22:25;

      const blob=pdf.output("blob"), file=new File([blob],filename,{type:"application/pdf"});
      if(navigator.canShare?.({files:[file]})&&navigator.share){
        await navigator.share({files:[file],title:"Invoice "+invoice.invoiceNumber,text:"R1 Car Wash invoice"});
      } else {
        pdf.save(filename);
        setMsg({ok:true,text:"PDF downloaded. Open your Downloads folder to share it."});
      }
    } catch(error) {
      if(error instanceof Error&&error.name==="AbortError") return;
      console.error("Invoice PDF export failed:",error);
      setMsg({ok:false,text:"Could not create or share the PDF. Please try again."});
    } finally { setSharing(null); }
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
