import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ["@hub/capture"],
  // Resume PDFs go through a server action; the 1 MB default silently dropped them. Vercel caps bodies at 4.5 MB.
  // staleTimes.dynamic keeps a visited page in the client router cache for 30 s, so going back is instant.
  experimental: { serverActions: { bodySizeLimit: "4mb" }, staleTimes: { dynamic: 30, static: 180 } },
  async redirects() {
    return [{ source: "/command-center", destination: "/today", permanent: false }];
  },
  async rewrites() {
    // /r/<slug>.md is a file-style URL for agents; the app serves it from a route handler.
    return { beforeFiles: [{ source: "/r/:slug.md", destination: "/api/card-md/:slug" }], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
};

export default config;
