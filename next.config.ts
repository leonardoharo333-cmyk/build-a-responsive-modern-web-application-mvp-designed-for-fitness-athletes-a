import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      // iOS fetches this without an extension and requires JSON.
      { source: "/.well-known/apple-app-site-association", headers: [{ key: "Content-Type", value: "application/json" }] },
      { source: "/manifest.webmanifest", headers: [{ key: "Content-Type", value: "application/manifest+json" }] },
    ];
  },
};
export default nextConfig;
