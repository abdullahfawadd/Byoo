ALTER TABLE "User" ALTER COLUMN "phone" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "email" TEXT;
CREATE UNIQUE INDEX "User_email_key" ON "User" ("email");
ALTER TABLE "User" ADD CONSTRAINT "User_identity_present" CHECK ("phone" IS NOT NULL OR "email" IS NOT NULL);
ALTER TABLE "User" ADD CONSTRAINT "User_email_canonical" CHECK ("email" IS NULL OR "email" = lower(btrim("email")));
