import { desc, eq, ilike, or, sql } from "drizzle-orm";
import Link from "next/link";
import { ContactRound, Phone, PhoneCall, Footprints, Banknote, CircleCheck, ArrowUpRight } from "kubai-icons-react/line";
import { db } from "@/db/client";
import { customers, invoices } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { loadCards, showsIndicator } from "@/lib/loyalty/queries";

export const dynamic = "force-dynamic";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSession();
  const q = ((await searchParams).q ?? "").trim();
  const like = `%${q.replace(/[%_\\\\]/g, "\\\\$&")}%`;
  const rows = await db.select({
      phone: customers.customerPhone,
      id: customers.id,
      name: customers.customerName,
      visits: sql<number>`count(${invoices.id}) filter (where ${invoices.paymentStatus} <> 'CANCELLED')`.mapWith(Number),
      spent: sql<number>`coalesce(sum(${invoices.paymentReceived}) filter (where ${invoices.paymentStatus} <> 'CANCELLED'), 0)`.mapWith(Number),
    }).from(customers)
      .leftJoin(invoices, eq(invoices.customerId, customers.id))
      .where(q ? or(ilike(customers.customerName, like), ilike(customers.customerPhone, like)) : undefined)
      .groupBy(customers.id).orderBy(desc(customers.id)).limit(200);
  const profileUrl = (id: number) => `/customers/CUST-${String(id).padStart(4, "0")}`;
  // Keep the existing active-card rule: only cards that currently show the LC indicator qualify.
  const active = new Set((await loadCards(db, rows.map((r) => r.phone).filter((phone): phone is string => phone !== null)))
    .filter(showsIndicator).map((c) => c.customerPhone));

  return (
    <section className="customers-page">
      <form className="customers-search" role="search">
        <label className="customers-search-field">
          <span className="sr-only">Search customers</span>
          <span className="customers-search-icon" aria-hidden="true">⌕</span>
          <input name="q" defaultValue={q} placeholder="Search customer name or phone..." />
        </label>
        <button type="submit">Search</button>
        {q && <Link href="/customers" className="r-btn r-btn-ghost">Clear</Link>}
      </form>

      <div className="customers-list-heading">
        <div>
          <h2>Customer list</h2>
          <p>{q ? `Search results for “${q}”` : "Your customer records"}</p>
        </div>
        <span className="customers-result-count">{rows.length}{rows.length === 200 ? "+" : ""} customers</span>
      </div>

      <div className="customers-grid">
        {rows.map((r) => (
          <article key={r.id} className="customer-card">
            <Link prefetch={false} className="customer-card-overlay-link" href={profileUrl(r.id)} aria-label={`View full profile for ${r.name}`}><span className="sr-only">View full profile for {r.name}</span></Link>
            <div className="customer-card-accent" />
            <div className="customer-card-body">
              <div className="customer-card-heading">
                <div className="customer-identity">
                  <h3>{r.name}</h3>
                  <span className="customer-id">CUST-{String(r.id).padStart(4, "0")}</span>
                </div>
                {r.phone && active.has(r.phone) && (
                  <span data-testid="lc-indicator" className="customer-lc-badge" title="Active loyalty card">
                    <CircleCheck size={14} color="currentColor" aria-hidden="true" /> LC Active
                  </span>
                )}
              </div>

              <div className="customer-phone-row">
                <span className="customer-phone-icon" aria-hidden="true"><Phone size={23} color="currentColor" /></span>
                <div className="customer-phone-copy">
                  <span>PHONE NUMBER</span>
                  <strong>{r.phone ?? "Not provided"}</strong>
                </div>
                {r.phone && <a className="customer-call-button" href={`tel:${r.phone}`} aria-label={`Call ${r.name}`} title="Call customer"><PhoneCall size={20} color="currentColor" /></a>}
              </div>

              <div className="customer-stats">
                <div className="customer-stat customer-stat-visits">
                  <span className="customer-stat-icon" aria-hidden="true"><Footprints size={21} color="currentColor" /></span>
                  <span className="customer-stat-divider" />
                  <div className="customer-stat-copy customer-stat-copy-visits">
                    <span className="customer-stat-label">TOTAL VISITS</span>
                    <strong>{r.visits}</strong>
                  </div>
                </div>
                <div className="customer-stat customer-stat-spent">
                  <span className="customer-stat-icon" aria-hidden="true"><Banknote size={21} color="currentColor" /></span>
                  <span className="customer-stat-divider" />
                  <div className="customer-stat-copy customer-stat-copy-spent">
                    <span className="customer-stat-label">TOTAL SPENT</span>
                    <strong>₹{Math.round(r.spent).toLocaleString("en-IN")}</strong>
                  </div>
                </div>
              </div>

              <div className="customer-card-footer">
                <Link prefetch={false} href={profileUrl(r.id)}>View full profile <span aria-hidden="true"><ArrowUpRight size={19} color="currentColor" /></span></Link>
              </div>
            </div>
          </article>
        ))}
      </div>

      {rows.length === 0 && (
        <div className="customers-empty">
          <span aria-hidden="true"><ContactRound size={32} color="currentColor" /></span>
          <strong>No customers found</strong>
          <p>Try searching with a different name or phone number.</p>
          {q && <Link href="/customers">Clear search</Link>}
        </div>
      )}
    </section>
  );
}
