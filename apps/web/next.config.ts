import type { NextConfig } from "next";

import { backend } from "./lib/backend";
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
