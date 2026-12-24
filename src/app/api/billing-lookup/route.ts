import { and, eq, desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { customerVehicles, customers, invoices } from "@/db/schema";
import { getSession } from "@/lib/auth/session";
import { indicatorFor, loadCards, showsIndicator } from "@/lib/loyalty/queries";

export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const u = new URL(req.url);
  const phone = u.searchParams.get("phone") ?? "";
  const category = u.searchParams.get("category") ?? "";
  const plate = (u.searchParams.get("plate") ?? "").trim().toUpperCase().replace(/\\s+/g, " ");
  const lookup = u.searchParams.get("lookup") ?? "phone";

  let customer: { name: string; phone: string; vehicleNumber: string; vehicleCategory: string; vehicleName: string } | null = null;
  let indicator: Awaited<ReturnType<typeof indicatorFor>> = null;

  if (lookup === "vehicle") {
    if (plate) {
      const [last] = await db.select().from(invoices)
        .where(eq(invoices.vehicleNumber, plate)).orderBy(desc(invoices.id)).limit(1);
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
        if (/^\\d{10}$/.test(phone)) indicator = await indicatorFor(db, phone, customer.vehicleCategory, customer.vehicleNumber);
      }
    }
  } else if (/^\\d{10}$/.test(phone)) {
    const [profile] = await db.select().from(customers).where(eq(customers.customerPhone, phone)).limit(1);
    const [last] = await db.select().from(invoices).where(eq(invoices.customerPhone, phone)).orderBy(desc(invoices.id)).limit(1);
    const activeCards = (await loadCards(db, [phone])).filter(showsIndicator);
    if (activeCards.length === 1) {
      const card = activeCards[0];
      const [vehicle] = profile
        ? await db.select().from(customerVehicles).where(and(eq(customerVehicles.customerId, profile.id), eq(customerVehicles.vehicleNumber, card.vehicleNumber))).limit(1)
        : [];
      customer = { name: profile?.customerName ?? "", phone, vehicleNumber: card.vehicleNumber, vehicleCategory: card.vehicleCategory, vehicleName: vehicle?.vehicleName ?? "" };
      indicator = await indicatorFor(db, phone, card.vehicleCategory, card.vehicleNumber);
    } else if (profile || last) {
      const lastPlate = last?.vehicleNumber ?? "";
      const [vehicle] = profile && lastPlate
        ? await db.select().from(customerVehicles).where(and(eq(customerVehicles.customerId, profile.id), eq(customerVehicles.vehicleNumber, lastPlate))).limit(1)
        : [];
      customer = {
        name: profile?.customerName ?? last?.customerName ?? "",
        phone,
        vehicleNumber: lastPlate,
        vehicleCategory: last?.vehicleCategory ?? "",
        vehicleName: vehicle?.vehicleName ?? last?.vehicleName ?? "",
      };
      indicator = category && plate ? await indicatorFor(db, phone, category, plate) : null;
    }
  }
  return NextResponse.json({ customer, indicator }, { headers: { "Cache-Control": "no-store" } });
}
