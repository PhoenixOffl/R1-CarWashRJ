import { and, eq, desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { customerVehicles, customers, invoices } from "@/db/schema";
import { getSession } from "@/lib/auth/session";
import { indicatorFor, loadCards, showsIndicator } from "@/lib/loyalty/queries";

// Used by the billing form: customer autofill + the LC indicator.
export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const u = new URL(req.url);
  const phone = u.searchParams.get("phone") ?? "";
  const category = u.searchParams.get("category") ?? "";
  const plate = u.searchParams.get("plate") ?? "";
  const lookup = u.searchParams.get("lookup") ?? "phone";

  let customer: { name: string; phone: string; vehicleNumber: string; vehicleCategory: string; vehicleName: string } | null = null;
  let indicator: Awaited<ReturnType<typeof indicatorFor>> = null;

  if (/^\d{10}$/.test(phone)) {
    const [c] = await db.select().from(customers).where(eq(customers.customerPhone, phone)).limit(1);
    const [last] = await db.select().from(invoices).where(eq(invoices.customerPhone, phone)).orderBy(desc(invoices.id)).limit(1);
    const activeCards = (await loadCards(db, [phone])).filter(showsIndicator);

    // A single active card can be identified by phone alone. Use its registered
    // vehicle details, not the customer's most recent invoice, for billing lookup.
    if (activeCards.length === 1) {
      const card = activeCards[0];
      const [vehicle] = c ? await db.select().from(customerVehicles).where(and(eq(customerVehicles.customerId, c.id), eq(customerVehicles.vehicleNumber, card.vehicleNumber))).limit(1) : [];
      customer = { name: c?.customerName ?? "", phone, vehicleNumber: card.vehicleNumber, vehicleCategory: card.vehicleCategory, vehicleName: vehicle?.vehicleName ?? "" };
      indicator = await indicatorFor(db, phone, card.vehicleCategory, card.vehicleNumber);
    } else {
      if (c) { const [vehicle] = last ? await db.select().from(customerVehicles).where(and(eq(customerVehicles.customerId, c.id), eq(customerVehicles.vehicleNumber, last?.vehicleNumber ?? ""))).limit(1) : []; customer = { name: c.customerName, phone, vehicleNumber: last?.vehicleNumber ?? "", vehicleCategory: last?.vehicleCategory ?? "", vehicleName: vehicle?.vehicleName ?? "" }; }
      // Multiple active cards require the operator to choose the correct vehicle.
      indicator = category && plate ? await indicatorFor(db, phone, category, plate) : null;
    }
ort { and, eq, desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { customerVehicles, customers, invoices } from "@/db/schema";
import { getSession } from "@/lib/auth/session";
import { indicatorFor, loadCards, showsIndicator } from "@/lib/loyalty/queries";

// Used by the billing form: customer autofill + the LC indicator.
export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const u = new URL(req.url);
  const phone = u.searchParams.get("phone") ?? "";
  const category = u.searchParams.get("category") ?? "";
  const plate = u.searchParams.get("plate") ?? "";
  const lookup = u.searchParams.get("lookup") ?? "phone";

  let customer: { name: string; phone: string; vehicleNumber: string; vehicleCategory: string; vehicleName: string } | null = null;
  let indicator: Awaited<ReturnType<typeof indicatorFor>> = null;

  if (/^\d{10}$/.test(phone)) {
    const [c] = await db.select().from(customers).where(eq(customers.customerPhone, phone)).limit(1);
    const [last] = await db.select().from(invoices).where(eq(invoices.customerPhone, phone)).orderBy(desc(invoices.id)).limit(1);
    const activeCards = (await loadCards(db, [phone])).filter(showsIndicator);

    // A single active card can be identified by phone alone. Use its registered
    // vehicle details, not the customer's most recent invoice, for billing lookup.
    if (activeCards.length === 1) {
      const card = activeCards[0];
      const [vehicle] = c ? await db.select().from(customerVehicles).where(and(eq(customerVehicles.customerId, c.id), eq(customerVehicles.vehicleNumber, card.vehicleNumber))).limit(1) : [];
      customer = { name: c?.customerName ?? "", phone, vehicleNumber: card.vehicleNumber, vehicleCategory: card.vehicleCategory, vehicleName: vehicle?.vehicleName ?? "" };
      indicator = await indicatorFor(db, phone, card.vehicleCategory, card.vehicleNumber);
    } else {
      if (c) { const [vehicle] = last ? await db.select().from(customerVehicles).where(and(eq(customerVehicles.customerId, c.id), eq(customerVehicles.vehicleNumber, last?.vehicleNumber ?? ""))).limit(1) : []; customer = { name: c.customerName, phone, vehicleNumber: last?.vehicleNumber ?? "", vehicleCategory: last?.vehicleCategory ?? "", vehicleName: vehicle?.vehicleName ?? "" }; }
      // Multiple active cards require the operator to choose the correct vehicle.
      indicator = category && plate ? await indicatorFor(db, phone, category, plate) : null;
    }
  } else if (plate.trim()) {
    // Independent vehicle-number lookup: find the latest invoice for this registration.
    const normalizedPlate = plate.trim().toUpperCase().replace(/\\s+/g, " ");
    const [last] = await db.select().from(invoices)
      .where(eq(invoices.vehicleNumber, normalizedPlate))
      .orderBy(desc(invoices.id)).limit(1);
    if (last) {
      const [profile] = last.customerPhone
        ? await db.select().from(customers).where(eq(customers.customerPhone, last.customerPhone)).limit(1)
        : [];
      const [vehicle] = last.customerId
        ? await db.select().from(customerVehicles).where(and(eq(customerVehicles.customerId, last.customerId), eq(customerVehicles.vehicleNumber, last.vehicleNumber))).limit(1)
        : [];
      customer = {
        name: profile?.customerName ?? last.customerName,
        phone: last.customerPhone ?? "",
        vehicleNumber: last.vehicleNumber,
        vehicleCategory: vehicle?.vehicleCategory ?? last.vehicleCategory,
        vehicleName: vehicle?.vehicleName ?? last.vehicleName ?? "",
      };
      if (lookup === "vehicle" && plate.trim()) {\n    // Independent vehicle-number lookup: find the latest invoice for this registration.\n    const normalizedPlate = plate.trim().toUpperCase().replace(/\\s+/g, " ");\n    const [last] = await db.select().from(invoices).where(eq(invoices.vehicleNumber, normalizedPlate)).orderBy(desc(invoices.id)).limit(1);\n    if (last) {\n      const [profile] = last.customerPhone ? await db.select().from(customers).where(eq(customers.customerPhone, last.customerPhone)).limit(1) : [];\n      const [vehicle] = last.customerId ? await db.select().from(customerVehicles).where(and(eq(customerVehicles.customerId, last.customerId), eq(customerVehicles.vehicleNumber, last.vehicleNumber))).limit(1) : [];\n      customer = { name: profile?.customerName ?? last.customerName, phone: last.customerPhone ?? "", vehicleNumber: last.vehicleNumber, vehicleCategory: vehicle?.vehicleCategory ?? last.vehicleCategory, vehicleName: vehicle?.vehicleName ?? last.vehicleName ?? "" };\n      if (/^\\d{10}$/.test(phone)) indicator = await indicatorFor(db, phone, customer.vehicleCategory, customer.vehicleNumber);\n    }\n  } else if (/^\\d{10}$/.test(phone)) {
        indicator = await indicatorFor(db, phone, customer.vehicleCategory, customer.vehicleNumber);
      }
    }
  }

  return NextResponse.json({ customer, indicator }, { headers: { "Cache-Control": "no-store" } });
}
