import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Database = ReturnType<typeof drizzle>;
const globalForDb = globalThis as unknown as {
  sql?: ReturnType<typeof postgres>;
  db?: Database;
};

/**
 * Initialize the database only when a request actually uses it.
 * This lets Vercel build and serve the UI before DATABASE_URL is configured.
 * Database-backed routes still return an error until a database is connected.
 */
function getDb(): Database {
  if (globalForDb.db) return globalForDb.db;

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Configure a PostgreSQL database to use billing and customer features.");

  // prepare:false is required for Neon's pooled (PgBouncer) connection string.
  const sql = globalForDb.sql ?? postgres(url, { max: 10, prepare: false });
  globalForDb.sql = sql;
  globalForDb.db = drizzle(sql, { schema });
  return globalForDb.db;
}

// A lazy proxy prevents database initialization during Next.js build-time imports.
export const db = new Proxy({} as Database, {
  get(_target, property) {
    const database = getDb();
    const value = Reflect.get(database as object, property);
    return typeof value === "function" ? value.bind(database) : value;
  },
});

export type Db = typeof db;
