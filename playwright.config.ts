import { defineConfig, devices } from "@playwright/test";

const applications = [
  { command: "node node_modules/tsx/dist/cli.mjs src/server.ts", cwd: "./apps/api", url: "http://localhost:4000/v1/health/ready" },
  { command: "node node_modules/next/dist/bin/next dev --port 3000", cwd: "./apps/web", url: "http://localhost:3000" },
  { command: "node node_modules/next/dist/bin/next dev --port 3001", cwd: "./apps/admin", url: "http://localhost:3001" },
];
const apiEnv = {
  DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://byoo:byoo_local_only@127.0.0.1:55432/byoo",
  REDIS_URL: process.env.REDIS_URL ?? "redis://127.0.0.1:56379",
  OTP_PROVIDER: process.env.OTP_PROVIDER ?? "demo",
  OTP_DEMO_CODE: process.env.OTP_DEMO_CODE ?? "123456",
  TRUSTED_ORIGINS: process.env.TRUSTED_ORIGINS ?? "http://localhost:3000,http://localhost:3001",
  BYOO_API_URL: "http://localhost:4000",
  NEXT_PUBLIC_BYOO_SOCKET_URL: "http://localhost:4000",
};
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 150_000,
  expect: { timeout: 25_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  // The checkout test explicitly captures masked evidence. Automatic traces and
  // screenshots can retain the revealed pass or typed staff verification code.
  use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:3000", trace: "off", screenshot: "off" },
  webServer: applications.map(app => ({ ...app, timeout: 180_000, reuseExistingServer: !process.env.CI, env: apiEnv })),
});
