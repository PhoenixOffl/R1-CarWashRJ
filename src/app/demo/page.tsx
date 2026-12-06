import Link from "next/link";

const stats = [
  ["Today's sales", "₹4,250", "+ 8 washes"],
  ["Total invoices", "1,284", "Demo records"],
  ["Customers", "846", "Sample data"],
  ["Active loyalty cards", "36", "Sample data"],
];
const invoices = [
  ["R1-1284", "TN 70 AB 1234", "SUV", "₹700", "Paid"],
  ["R1-1283", "TN 70 CD 5678", "Hatchback", "₹500", "Paid"],
  ["R1-1282", "TN 70 EF 9012", "Sedan", "₹600", "Pending"],
  ["R1-1281", "TN 70 GH 3456", "Bike", "₹150", "Paid"],
];
const customers = [
  ["Arun Kumar", "98765 43210", "12 visits"],
  ["Karthik", "98765 12340", "8 visits"],
  ["Suresh", "98765 67890", "5 visits"],
];

export default function DemoPage() {
  return (
    <main style={{ minHeight: "100vh", background: "#f5f5f6", color: "#171717", padding: "24px 16px 48px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 22 }}>
          <div>
            <div style={{ fontSize: 25, fontWeight: 950, letterSpacing: "-1px" }}><span style={{ color: "#e21b2d" }}>R1</span> CAR WASH</div>
            <div style={{ color: "#666", fontSize: 12, letterSpacing: 2, fontWeight: 700 }}>MANAGER DASHBOARD · HOSUR</div>
          </div>
          <Link href="/login" style={{ color: "#c91525", fontWeight: 800, textDecoration: "none" }}>← Back to login</Link>
        </div>
        <div style={{ background: "#fff0f1", border: "1px solid #ffc5ca", color: "#a20d1b", borderRadius: 12, padding: "12px 15px", marginBottom: 20, fontSize: 13, fontWeight: 800 }}>
          DEMO PREVIEW — All names, vehicle numbers, invoices and amounts below are fictional sample data. No real business records are connected.
        </div>
        <h1 style={{ fontSize: 26, fontWeight: 900, margin: "8px 0 4px" }}>Dashboard</h1>
        <p style={{ color: "#777", margin: "0 0 20px" }}>Here's what's happening at your car wash.</p>
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12, marginBottom: 24 }}>
          {stats.map(([label, value, note]) => <div key={label} style={{ background: "#fff", border: "1px solid #e7e7e7", borderRadius: 14, padding: 18 }}>
            <div style={{ color: "#777", fontSize: 13, fontWeight: 700 }}>{label}</div>
            <div style={{ fontSize: 28, fontWeight: 900, margin: "8px 0 3px" }}>{value}</div>
            <div style={{ color: "#888", fontSize: 12 }}>{note}</div>
          </div>)}
        </section>
        <section style={{ background: "#fff", border: "1px solid #e7e7e7", borderRadius: 14, padding: 18, marginBottom: 18, overflowX: "auto" }}>
          <h2 style={{ fontSize: 18, fontWeight: 850, margin: "0 0 14px" }}>Recent invoices</h2>
          <table style={{ width: "100%", minWidth: 540, borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
            <thead><tr>{["Invoice", "Vehicle", "Category", "Amount", "Status"].map(x => <th key={x} style={{ padding: 10, color: "#777", borderBottom: "1px solid #eee" }}>{x}</th>)}</tr></thead>
            <tbody>{invoices.map(row => <tr key={row[0]}>{row.map((v, i) => <td key={i} style={{ padding: 11, borderBottom: "1px solid #f0f0f0", fontWeight: i === 4 ? 800 : 500, color: i === 4 ? (v === "Paid" ? "#16834a" : "#bd7211") : "#222" }}>{v}</td>)}</tr>)}</tbody>
          </table>
        </section>
        <section style={{ background: "#fff", border: "1px solid #e7e7e7", borderRadius: 14, padding: 18 }}>
          <h2 style={{ fontSize: 18, fontWeight: 850, margin: "0 0 14px" }}>Recent customers</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10 }}>
            {customers.map(([name, phone, visits]) => <div key={phone} style={{ background: "#fafafa", borderRadius: 10, padding: 13 }}>
              <div style={{ fontWeight: 800 }}>{name}</div><div style={{ color: "#777", fontSize: 13, marginTop: 4 }}>{phone}</div><div style={{ color: "#c91525", fontSize: 12, fontWeight: 800, marginTop: 8 }}>{visits}</div>
            </div>)}
          </div>
        </section>
        <p style={{ color: "#888", fontSize: 11, textAlign: "center", marginTop: 24 }}>R1 CAR WASH · DEMO MODE · NOT CONNECTED TO A DATABASE</p>
      </div>
    </main>
  );
}
