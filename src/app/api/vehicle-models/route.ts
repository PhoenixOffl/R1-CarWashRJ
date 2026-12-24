import { and, ilike, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { vehicleModels } from "@/db/schema";
import { getSession } from "@/lib/auth/session";

export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 1 || q.length > 80) return NextResponse.json([]);
  const rows = await db.select({ make: vehicleModels.make, modelName: vehicleModels.modelName, vehicleCategory: vehicleModels.vehicleCategory })
    .from(vehicleModels)
    .where(and(eq(vehicleModels.isActive, true), ilike(vehicleModels.searchName, `%${q}%`)))
    .limit(12);
  return NextResponse.json(rows, { headers: { "Cache-Control": "no-store" } });
}
