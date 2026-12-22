-- Add stable customer and vehicle identities without rewriting historical invoice data.
-- Safe to run once on the existing schema after confirming the target database.
ALTER TABLE "customers" ALTER COLUMN "customer_phone" DROP NOT NULL;
ALTER TABLE "customers" ALTER COLUMN "customer_name" SET DEFAULT 'Walk-in Customer';

CREATE TABLE "customer_vehicles" (
  "id" bigserial PRIMARY KEY NOT NULL,
  "customer_id" bigint NOT NULL REFERENCES "customers"("id") ON DELETE CASCADE,
  "vehicle_number" text NOT NULL,
  "vehicle_category" text NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "customer_vehicles_customer_plate_unique" UNIQUE ("customer_id", "vehicle_number")
);
CREATE INDEX "idx_customer_vehicles_plate" ON "customer_vehicles" USING btree ("vehicle_number");
CREATE INDEX "idx_customer_vehicles_customer" ON "customer_vehicles" USING btree ("customer_id");

ALTER TABLE "invoices" ADD COLUMN "customer_id" bigint REFERENCES "customers"("id");
ALTER TABLE "invoices" ADD COLUMN "vehicle_id" bigint REFERENCES "customer_vehicles"("id");
CREATE INDEX "idx_invoices_customer_id" ON "invoices" USING btree ("customer_id");
CREATE INDEX "idx_invoices_vehicle_id" ON "invoices" USING btree ("vehicle_id");

-- Backfill stable customer links for invoices that already have a matching phone.
-- The existing customers table has a unique constraint on customer_phone.
UPDATE "invoices" AS i
SET "customer_id" = c."id"
FROM "customers" AS c
WHERE i."customer_phone" IS NOT NULL
  AND i."customer_phone" = c."customer_phone";

-- Normalize plates and create exactly one vehicle row per customer/normalized plate.
-- If historical invoices disagree on category, use the category from the latest invoice.
-- Ignore values that contain no letters or digits after normalization.
WITH normalized_invoices AS (
  SELECT
    i."id" AS invoice_id,
    i."customer_id",
    UPPER(REGEXP_REPLACE(TRIM(i."vehicle_number"), '[^A-Za-z0-9]', '', 'g')) AS normalized_plate,
    i."vehicle_category"
  FROM "invoices" AS i
  WHERE i."customer_id" IS NOT NULL
),
latest_vehicle AS (
  SELECT DISTINCT ON ("customer_id", normalized_plate)
    "customer_id",
    normalized_plate,
    "vehicle_category"
  FROM normalized_invoices
  WHERE normalized_plate <> ''
  ORDER BY "customer_id", normalized_plate, invoice_id DESC
)
INSERT INTO "customer_vehicles" ("customer_id", "vehicle_number", "vehicle_category")
SELECT "customer_id", normalized_plate, "vehicle_category"
FROM latest_vehicle
ON CONFLICT ("customer_id", "vehicle_number") DO NOTHING;

-- Link every eligible historical invoice to its customer/vehicle profile.
-- Historical invoice fields (including original vehicle_number) remain unchanged.
UPDATE "invoices" AS i
SET "vehicle_id" = v."id"
FROM "customer_vehicles" AS v
WHERE i."customer_id" = v."customer_id"
  AND UPPER(REGEXP_REPLACE(TRIM(i."vehicle_number"), '[^A-Za-z0-9]', '', 'g')) = v."vehicle_number"
  AND UPPER(REGEXP_REPLACE(TRIM(i."vehicle_number"), '[^A-Za-z0-9]', '', 'g')) <> '';
