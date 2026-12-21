-- Add stable customer and vehicle identities without rewriting historical invoice data.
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
UPDATE "invoices" AS i
SET "customer_id" = c."id"
FROM "customers" AS c
WHERE i."customer_phone" IS NOT NULL
  AND i."customer_phone" = c."customer_phone";

-- Create one vehicle record per customer/plate pair found in existing invoices.
INSERT INTO "customer_vehicles" ("customer_id", "vehicle_number", "vehicle_category")
SELECT DISTINCT i."customer_id", UPPER(REGEXP_REPLACE(TRIM(i."vehicle_number"), '[^A-Za-z0-9]', '', 'g')), i."vehicle_category"
FROM "invoices" AS i
WHERE i."customer_id" IS NOT NULL
  AND TRIM(i."vehicle_number") <> ''
ON CONFLICT ("customer_id", "vehicle_number") DO NOTHING;

UPDATE "invoices" AS i
SET "vehicle_id" = v."id"
FROM "customer_vehicles" AS v
WHERE i."customer_id" = v."customer_id"
  AND UPPER(REGEXP_REPLACE(TRIM(i."vehicle_number"), '[^A-Za-z0-9]', '', 'g')) = v."vehicle_number";
