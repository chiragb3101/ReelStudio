import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Read from disk when the server starts, which the bundler cannot see.
  outputFileTracingIncludes: { "/api/ai": ["./skills/**/*"] },
  // The desktop app ships the server with only what it needs. See desktop/build.mjs.
  ...(process.env.REELSTUDIO_DESKTOP ? { output: "standalone" as const, outputFileTracingRoot: import.meta.dirname } : {}),
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
