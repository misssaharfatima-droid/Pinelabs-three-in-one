import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: { ignoreDuringBuilds: true },
  webpack: (config) => {
    // exceljs ships node-only optional deps; browser build must not resolve them
    config.resolve.fallback = {
      ...(config.resolve.fallback || {}),
      fs: false,
      path: false,
      crypto: false,
      stream: false,
      buffer: false,
      process: false,
    };
    return config;
  },
};

export default nextConfig;
