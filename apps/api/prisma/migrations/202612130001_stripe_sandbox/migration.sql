ALTER TABLE "Supplier" ADD COLUMN "stripeAccount" TEXT UNIQUE;
CREATE TABLE "StripePayment" (
 "orderId" UUID PRIMARY KEY REFERENCES "Order"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 intent TEXT UNIQUE, charge TEXT UNIQUE, amount INTEGER NOT NULL CHECK(amount > 0),
 currency TEXT NOT NULL DEFAULT 'pkr' CHECK(currency = 'pkr'),
 state TEXT NOT NULL DEFAULT 'pending', "paidAt" TIMESTAMPTZ, receipt TEXT,
 refunded INTEGER NOT NULL DEFAULT 0 CHECK(refunded BETWEEN 0 AND amount),
 "refundTarget" INTEGER NOT NULL DEFAULT 0 CHECK("refundTarget" BETWEEN 0 AND amount),
 transfer TEXT UNIQUE, destination TEXT, "transferState" TEXT NOT NULL DEFAULT 'blocked',
 "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE "StripeEvent" (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL, "objectId" TEXT NOT NULL,
 "orderId" UUID, "recordedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX "StripeEvent_orderId_idx" ON "StripeEvent"("orderId");
