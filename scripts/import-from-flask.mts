// Copies the Flask app's data into the new database. Read-only on the source.
//
//   SOURCE_DATABASE_URL=<old db>  DATABASE_URL=<new db>  npx tsx scripts/import-from-flask.mts
//   ... npx tsx scripts/import-from-flask.mts --apply
//
// Import runs in ONE transaction on the target. The source is never modified.
import postgres from "postgres";

const src = process.env.SOURCE_DATABASE_URL;
const dst = process.env.DATABASE_URL;

if (!src || !dst) {
  console.error("Set SOURCE_DATABASE_URL (old database) and DATABASE_URL (new database).");
  process.exit(1);
}

function databaseIdentity(value: string): string {
  const url = new URL(value);
  const host = url.hostname.toLowerCase().replace("-pooler", "");
  return `${url.protocol}//${host}${url.pathname}`;
}

try {
  if (databaseIdentity(src) === databaseIdentity(dst)) {
    console.error("Source and target resolve to the same database. Refusing to continue.");
    process.exit(1);
  }
} catch {
  console.error("SOURCE_DATABASE_URL and DATABASE_URL must be valid PostgreSQL URLs.");
  process.exit(1);
}

const apply = process.argv.includes("--apply");
const from = postgres(src, { max: 1, prepare: false });
const to = postgres(dst, { max: 1, prepare: false });

// Parents before children. customer_vehicles is rebuilt from historical invoices
// after import so stable IDs can be assigned even when the Flask schema predates it.
const TABLES = [
  "customers",
  "pricing_items",
  "pricing_audit_log",
  "invoices",
  "invoice_items",
  "loyalty_cards",
  "loyalty_visits",
  "loyalty_packages",
  "loyalty_redemptions",
];

const TARGET_EMPTY_TABLES = [
  ...TABLES,
  "customer_vehicles",
  "invoice_payments",
  "invoice_audit",
];

const tableExists = async (db: postgres.Sql, table: string) => {
  const rows = await db`
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = ${table}
  `;
  return rows.length > 0;
};

const cols = async (db: postgres.Sql, table: string) =>
  (await db`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${table}
    ORDER BY ordinal_position
  `).map((row) => row.column_name as string);

try {
  const report: string[] = [];
  const targetCols: Record<string, string[]> = {};

  for (const table of TABLES) {
    if (!(await tableExists(to, table))) {
      throw new Error(`Target table ${table} is missing. Run Drizzle migrations first.`);
    }
    targetCols[table] = await cols(to, table);
  }

  await to.begin(async (tx) => {
    for (const table of TARGET_EMPTY_TABLES) {
      const targetTable = await tx`
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = ${table}
      `;
      if (!targetTable.length) continue;
      const [{ count }] = await tx`SELECT count(*)::int AS count FROM ${tx(table)}`;
      if (Number(count) > 0) {
        throw new Error(`Target table ${table} already has ${count} rows. Import into an empty target only.`);
      }
    }

    for (const table of TABLES) {
      if (!(await tableExists(from, table))) {
        report.push(`  ${table}: source table not present; skipped`);
        continue;
      }

      const sourceColumns = await cols(from, table);
      const common = sourceColumns.filter((column) => targetCols[table].includes(column));
      const dropped = sourceColumns.filter((column) => !targetCols[table].includes(column));

      if (dropped.length) {
        report.push(`  note: ${table}: source columns not in target schema, skipped: ${dropped.join(", ")}`);
      }
      if (!common.length) {
        report.push(`  ${table}: no common columns; skipped`);
        continue;
      }

      const rows = await from.unsafe(
        `SELECT ${common.map((column) => `"${column}"`).join(", ")} FROM "${table}" ORDER BY id`
      );

      for (let index = 0; index < rows.length; index += 500) {
        const chunk = rows.slice(index, index + 500);
        await tx`INSERT INTO ${tx(table)} ${tx(chunk as never, ...common)}`;
      }

      await tx.unsafe(
        `SELECT setval(pg_get_serial_sequence('${table}', 'id'), GREATEST((SELECT COALESCE(MAX(id), 0) FROM "${table}"), 1), (SELECT COUNT(*) > 0 FROM "${table}"))`
      );
      report.push(`  ${table}: ${rows.length} rows`);
    }

    // Restore stable customer links from the imported historical phone numbers.
    await tx.unsafe(`
      UPDATE invoices AS i
      SET customer_id = c.id
      FROM customers AS c
      WHERE i.customer_phone IS NOT NULL
        AND i.customer_phone = c.customer_phone
    `);

    // Create one canonical vehicle row per customer + normalized plate.
    await tx.unsafe(`
      INSERT INTO customer_vehicles (customer_id, vehicle_number, vehicle_category)
      SELECT DISTINCT ON (
        i.customer_id,
        UPPER(REGEXP_REPLACE(TRIM(i.vehicle_number), '[^A-Za-z0-9]', '', 'g'))
      )
        i.customer_id,
        UPPER(REGEXP_REPLACE(TRIM(i.vehicle_number), '[^A-Za-z0-9]', '', 'g')),
        i.vehicle_category
      FROM invoices AS i
      WHERE i.customer_id IS NOT NULL
        AND TRIM(i.vehicle_number) <> ''
        AND REGEXP_REPLACE(TRIM(i.vehicle_number), '[^A-Za-z0-9]', '', 'g') <> ''
      ORDER BY
        i.customer_id,
        UPPER(REGEXP_REPLACE(TRIM(i.vehicle_number), '[^A-Za-z0-9]', '', 'g')),
        i.id DESC
      ON CONFLICT (customer_id, vehicle_number) DO NOTHING
    `);

    await tx.unsafe(`
      UPDATE invoices AS i
      SET vehicle_id = v.id
      FROM customer_vehicles AS v
      WHERE i.customer_id = v.customer_id
        AND UPPER(REGEXP_REPLACE(TRIM(i.vehicle_number), '[^A-Za-z0-9]', '', 'g')) = v.vehicle_number
    `);

    report.push("  customer/vehicle links: backfilled from invoice history");

    // Named sequences continue from the source database's last issued values.
    for (const sequence of ["r1_invoice_number_seq", "r1_historical_reference_seq"]) {
      const sequenceExists = await from`
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = ${sequence} AND c.relkind = 'S'
      `;
      if (!sequenceExists.length) {
        report.push(`  ${sequence}: source sequence not present; left at target default`);
        continue;
      }
      const [state] = await from.unsafe(
        `SELECT last_value::bigint AS value, is_called AS called FROM "${sequence}"`
      );
      await tx.unsafe(`SELECT setval('${sequence}', ${Number(state.value)}, ${Boolean(state.called)})`);
      report.push(`  ${sequence}: continues after ${state.called ? state.value : 0}`);
    }

    const query = async (statement: string) => tx.unsafe(statement);
    const invoiceTotals = async (database: postgres.Sql) =>
      (await database.unsafe(`
        SELECT
          COALESCE(SUM(grand_total), 0)::float8 AS total,
          COALESCE(SUM(payment_received), 0)::float8 AS received
        FROM invoices
      `))[0];

    const oldTotals = await invoiceTotals(from);
    const newTotals = (await query(`
      SELECT
        COALESCE(SUM(grand_total), 0)::float8 AS total,
        COALESCE(SUM(payment_received), 0)::float8 AS received
      FROM invoices
    `))[0];

    const totalsMatch =
      oldTotals.total === newTotals.total &&
      oldTotals.received === newTotals.received;

    report.push(
      `  invoice totals: source ${oldTotals.total}/${oldTotals.received}, target ${newTotals.total}/${newTotals.received} -> ${totalsMatch ? "MATCH" : "MISMATCH"}`
    );
    if (!totalsMatch) throw new Error("Invoice totals differ after import.");

    const warn = async (label: string, statement: string) => {
      const rows = await query(statement);
      if (rows.length) {
        report.push(
          `  CHECK ${label}: ${rows.length}\n` +
          rows.slice(0, 10).map((row) => `     ${JSON.stringify(row)}`).join("\n")
        );
      }
    };

    await warn(
      "cards still marked active although a free wash was already given",
      `SELECT c.card_number FROM loyalty_cards c
       WHERE c.status = 'active'
         AND EXISTS (
           SELECT 1 FROM loyalty_redemptions r
           WHERE r.loyalty_card_id = c.id AND r.redemption_type = 'free_reward'
         )`
    );

    await warn(
      "vehicles with more than one active card",
      `SELECT upper(regexp_replace(vehicle_number, '[^A-Za-z0-9]', '', 'g')) AS plate,
              count(*) AS cards
       FROM loyalty_cards
       WHERE status = 'active'
         AND expiry_date >= to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')
       GROUP BY 1 HAVING count(*) > 1`
    );

    await warn(
      "cards where stored paid-visit count differs from counted visits",
      `SELECT c.card_number, c.previous_paid_visits AS stored,
         (SELECT count(*) FROM loyalty_visits v
          WHERE v.loyalty_card_id = c.id
            AND v.visit_type IN ('historical_paid','paid','prepaid')
            AND NOT v.is_cancelled)::int AS counted
       FROM loyalty_cards c
       WHERE c.previous_paid_visits <> (
         SELECT count(*) FROM loyalty_visits v
         WHERE v.loyalty_card_id = c.id
           AND v.visit_type IN ('historical_paid','paid','prepaid')
           AND NOT v.is_cancelled
       )`
    );

    if (!apply) throw Object.assign(new Error("DRY RUN"), { dry: true });
  }).catch((error) => {
    if (!(error as { dry?: boolean }).dry) throw error;
    report.push("\nDRY RUN: nothing was saved. Re-run with --apply to save.");
  });

  console.log((apply ? "IMPORT APPLIED\n" : "") + report.join("\n"));
} catch (error) {
  console.error(
    "IMPORT FAILED. The target transaction was rolled back; source was not modified:\n",
    (error as Error).message
  );
  process.exitCode = 1;
} finally {
  await from.end();
  await to.end();
}
