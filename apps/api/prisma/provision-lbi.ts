import { pathToFileURL } from "node:url";
import { db } from "../src/db.js";
import { emailSchema } from "../src/email-otp.js";
import { audit } from "../src/http.js";

// Database operator command only. Never promote an existing customer or move staff.
export async function provisionLbi(address: string, sectorId: string) {
  const email = emailSchema.parse(address);
  const sector = sectorId.trim().toUpperCase();
  return db.$transaction(async tx => {
    if (!await tx.sector.findUnique({ where: { id: sector } }))
      throw new Error("Unknown sector.");
    const matches = await tx.user.findMany({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { role: true, sector: true, email: true }, take: 2,
    });
    if (matches.length) {
      const existing = matches[0];
      if (matches.length === 1 && existing.email === email &&
          existing.role === "LBI_ADMIN" && existing.sector === sector)
        return "already assigned";
      throw new Error("Email already in use. No assignment changed.");
    }
    const user = await tx.user.create({
      data: { email, sector, role: "LBI_ADMIN", name: sector + " Hub Administrator" },
    });
    await audit(tx, null, null, "LBI_PROVISIONED", { sector, userId: user.id });
    return "created";
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { LBI_EMAIL, LBI_SECTOR, DATABASE_URL } = process.env;
    if (!LBI_EMAIL || !LBI_SECTOR || !DATABASE_URL)
      throw new Error("Set DATABASE_URL, LBI_EMAIL and LBI_SECTOR.");
    console.info("LBI account", await provisionLbi(LBI_EMAIL, LBI_SECTOR));
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    console.error(/^(Set DATABASE_URL|Unknown sector|Email already in use)/.test(message)
      ? message : "Provisioning failed. Check the email and database connection.");
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}
