import { desc, ilike, or, sql } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db/client";
import { customers, invoices } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { loadCards, showsIndicator } from "@/lib/loyalty/queries";

export const dynamic = "force-dynamic";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSession();
  const q = ((await searchParams).q ?? "").trim();
  const like = `%${q.replace(/[%_\\\\]/g, "\\\\$&")}%`;
  const [rows, totalRows] = await Promise.all([
    db.select({
      phone: customers.customerPhone,
      name: customers.customerName,
      visits: sql<number>`count(${invoices.id}) filter (where ${invoices.paymentStatus} <> 'CANCELLED')`.mapWith(Number),
      spent: sql<number>`coalesce(sum(${invoices.paymentReceived}) filter (where ${invoices.paymentStatus} <> 'CANCELLED'), 0)`.mapWith(Number),
    }).from(customers)
      .leftJoin(invoices, sql`${invoices.customerPhone} = ${customers.customerPhone}`)
      .where(q ? or(ilike(customers.customerName, like), ilike(customers.customerPhone, like)) : undefined)
      .groupBy(customers.id).orderBy(desc(customers.id)).limit(200),
    db.select({ count: sql<number>`count(*)`.mapWith(Number) }).from(customers),
  ]);
  // Keep the existing active-card rule: only cards that currently show the LC indicator qualify.
  const active = new Set((await loadCards(db, rows.map((r) => r.phone)))
    .filter(showsIndicator).map((c) => c.customerPhone));

  return (
    <section className="customers-page">
      <div className="customers-summary">
        <div className="customers-summary-icon" aria-hidden="true">♙</div>
        <div>
          <div className="customers-summary-line">
            <strong>{totalRows[0]?.count ?? 0}</strong>
            <span className="customers-summary-label">Registered Customers</span>
          </div>
        </div>
      </div>

      <form className="customers-search" role="search">
        <label className="customers-search-field">
          <span className="sr-only">Search customers</span>
          <span className="customers-search-icon" aria-hidden="true">⌕</span>
          <input name="q" defaultValue={q} placeholder="Search customer name or phone..." />
          {q && <Link href="/customers" className="customers-clear" aria-label="Clear search">×</Link>}
        </label>
        <button type="submit">Search</button>
      </form>

      <div className="customers-list-heading">
        <div>
          <h2>Customer list</h2>
          <p>{q ? `Search results for “${q}”` : "Your customer records"}</p>
        </div>
        <span className="customers-result-count">{rows.length}{rows.length === 200 ? "+" : ""} shown</span>
      </div>

      <div className="customers-grid">
        {rows.map((r) => (
          <article key={r.phone} className="customer-card">
            <Link className="customer-card-overlay-link" href={`/customers/${encodeURIComponent(r.phone)}`} aria-label={`View full profile for ${r.name}`}><span className="sr-only">View full profile for {r.name}</span></Link>
            <div className="customer-card-accent" />
            <div className="customer-card-body">
              <div className="customer-card-heading">
                <div className="customer-identity">
                  <h3>{r.name}</h3>
                  <span>Customer</span>
                </div>
                {active.has(r.phone) && (
                  <span data-testid="lc-indicator" className="customer-lc-badge" title="Active loyalty card">
                    <span aria-hidden="true">✓</span> LC Active
                  </span>
                )}
              </div>

              <div className="customer-phone-row">
                <span className="customer-phone-icon" aria-hidden="true">⌕</span>
                <div className="customer-phone-copy">
                  <span>PHONE NUMBER</span>
                  <strong>{r.phone}</strong>
                </div>
                <a className="customer-call-button" href={`tel:${r.phone}`} aria-label={`Call ${r.name}`} title="Call customer">☎</a>
              </div>

              <div className="customer-stats">
                <div className="customer-stat">
                  <span className="customer-stat-icon" aria-hidden="true">♧</span>
                  <span className="customer-stat-label">TOTAL VISITS</span>
                  <strong>{r.visits}</strong>
                </div>
                <div className="customer-stat">
                  <span className="customer-stat-icon" aria-hidden="true">▣</span>
                  <span className="customer-stat-label">TOTAL SPENT</span>
                  <strong>₹{r.spent.toFixed(2)}</strong>
                </div>
              </div>

              <div className="customer-card-footer">
                <Link href={`/customers/${encodeURIComponent(r.phone)}`}>
                  View full profile <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>

      {rows.length === 0 && (
        <div className="customers-empty">
          <span aria-hidden="true">♙</span>
          <strong>No customers found</strong>
          <p>Try searching with a different name or phone number.</p>
          {q && <Link href="/customers">Clear search</Link>}
        </div>
      )}
    </section>
  );
}
