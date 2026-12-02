import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  async rewrites() {
    const api = process.env.API_INTERNAL_URL || "http://api:4000";
    const analytics = process.env.ANALYTICS_INTERNAL_URL || "http://analytics:8000";
    return [
      { source: "/api/:path*", destination: `${api}/:path*` },
      { source: "/analytics/:path*", destination: `${analytics}/:path*` },
    ];
  },
};

export default nextConfig;
