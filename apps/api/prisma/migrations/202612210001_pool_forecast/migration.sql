ALTER TABLE "Pool" ADD COLUMN "forecastModel" TEXT,
  ADD COLUMN "forecastQuantity" INTEGER,
  ADD COLUMN "forecastReasons" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "StripePayment" ADD COLUMN "checkedAt" TIMESTAMPTZ;
