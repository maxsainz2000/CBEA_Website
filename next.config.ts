import type { NextConfig } from "next";
import {
  getSecurityHeaders,
  STRICT_TRANSPORT_SECURITY_HEADER,
} from "./lib/security/headers";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  async headers() {
    const isProduction = process.env.NODE_ENV === "production";
    const rules: Awaited<ReturnType<NonNullable<NextConfig["headers"]>>> = [
      {
        source: "/(.*)",
        headers: getSecurityHeaders({
          supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
          isProduction,
          isHttps: false,
        }),
      },
    ];

    if (isProduction) {
      rules.push({
        source: "/(.*)",
        has: [
          {
            type: "header",
            key: "x-forwarded-proto",
            value: "^https(\\s*,.*)?$",
          },
        ],
        headers: [STRICT_TRANSPORT_SECURITY_HEADER],
      });
    }

    return rules;
  },
};

export default nextConfig;
