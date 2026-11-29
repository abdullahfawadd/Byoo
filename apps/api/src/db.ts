import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Prisma } from "./generated/prisma/client.js";
import { Redis } from "ioredis";

export const db = new PrismaClient({adapter: new PrismaPg({
  connectionString: process.env.DATABASE_URL ?? "postgresql://byoo:byoo@localhost:5432/byoo",
  max: 15, connectionTimeoutMillis: 15000,
})});
export const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
export const redis = new Redis(redisUrl, {lazyConnect: true, maxRetriesPerRequest: 1});
redis.on("error", () => {});
export type Tx = Prisma.TransactionClient;
export { Prisma };
export const now = () => new Date();
export const hours = (n:number) => n * 3_600_000;
export const secret = () => {
  const value = process.env.JWT_SECRET ?? process.env.AUTH_SECRET;
  if (value && value.length >= 32) return value;
  if (process.env.NODE_ENV === "production") throw new Error("JWT_SECRET must contain at least 32 characters");
  return "byoo-local-development-signing-secret-change-in-production";
};
