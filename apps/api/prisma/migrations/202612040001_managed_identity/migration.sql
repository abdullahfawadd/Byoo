ALTER TABLE "User" ADD COLUMN "neonSubject" TEXT;
CREATE UNIQUE INDEX "User_neonSubject_key" ON "User"("neonSubject");
