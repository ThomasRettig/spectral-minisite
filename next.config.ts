import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Disable the experimental turbopack root detection which is causing the 'frede' folder issue
  transpilePackages: ['../pkg'], 
  webpack: (config, { isServer }) => {
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      layers: true,
    };

    // Standard fix for WASM in Next.js
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
      };
    }

    return config;
  },
};

export default nextConfig;