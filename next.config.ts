import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse", "epub-gen-memory"],
};

export default nextConfig;
