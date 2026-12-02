import type { NextConfig } from "next";

const backend = (process.env.BYOO_API_URL ?? process.env.API_URL
  ?? (process.env.VERCEL_ENV ? "https://byoo-rest.onrender.com" : "http://localhost:4000")).replace(/\/+$/, "");
const config: NextConfig = {
  devIndicators: false,
  transpilePackages: ["@byoo/contracts", "@byoo/design"],
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: `${backend}/v1/:path*` },
      { source: "/realtime", destination: `${backend}/socket.io/` },
    ];
  },
};
export default config;
