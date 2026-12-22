CREATE TABLE "invoice_payments" (
  "id" bigserial PRIMARY KEY NOT NULL,
  "invoice_number" text NOT NULL,
  "method" text NOT NULL,
  "amount" double precision NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "invoice_payments_method_check" CHECK ("invoice_payments"."method" IN ('CASH','UPI','CARD')),
  CONSTRAINT "invoice_payments_amount_check" CHECK ("invoice_payments"."amount" > 0)
);
--> statement-breakpoint
CREATE INDEX "idx_invoice_payments_invoice" ON "invoice_payments" USING btree ("invoice_number");