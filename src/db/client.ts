import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Database = ReturnType<typeof drizzle>;
const globalForDb = globalThis as unknown as {
  sql?: ReturnType<typeof postgres>;
  db?: Database;
};

/**
 * Lazily create one reusable PostgreSQL pool per Node.js runtime.
 *
 * Set DATABASE_URL to the Neon pooled connection string for the running app.
 * The direct connection string is reserved for Drizzle migrations and the
 * one-time Flask data import. prepare:false is required by PgBouncer.
 */
function getDb(): Database {
  if (globalForDb.db) return globalForDb.db;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Configure the PostgreSQL pooled connection string."
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.");
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must use the postgres:// or postgresql:// protocol.");
  }

  // Keep the pool modest for serverless instances and reuse connections.
  const sql = globalForDb.sql ?? postgres(url, {
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  });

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
