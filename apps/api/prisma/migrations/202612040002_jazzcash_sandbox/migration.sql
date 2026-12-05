CREATE TABLE "JazzCashSandboxAttempt" (
  "orderId" uuid PRIMARY KEY REFERENCES "Order"(id) ON DELETE RESTRICT,
  "actorId" uuid NOT NULL,
  "idempotencyKey" varchar(160) NOT NULL,
  "reference" varchar(20) NOT NULL UNIQUE,
  "amount" integer NOT NULL CHECK ("amount" > 0),
  "status" varchar(8) NOT NULL CHECK ("status" IN ('PENDING','UNKNOWN','VERIFIED','DECLINED')),
  "providerCode" varchar(3),
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL,
  UNIQUE ("actorId","idempotencyKey")
);
