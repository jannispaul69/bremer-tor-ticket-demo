import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Eingebaute Testdatenbank (nur ohne Supabase): WebAssembly-Dateien mit ausliefern
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: { "/api/wallet/**": ["./public/designs/*/wallet/strip*.png"], "/**": ["./node_modules/@electric-sql/pglite/dist/pglite.*", "./node_modules/@electric-sql/pglite/dist/pgcrypto.tar.gz"] },
  images: { remotePatterns: [{ protocol: "https", hostname: "images.pexels.com" }, { protocol: "https", hostname: "static.wixstatic.com" }, { protocol: "https", hostname: "*.supabase.co" }] },
  // Erste klickbare Demo (statisches HTML) unter /demo
  async redirects() {
    return [{ source: "/demo", destination: "/demo/index.html", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
      // Testversion (ohne Supabase) gar nicht in Suchmaschinen
      ...(process.env.SUPABASE_SERVICE_ROLE_KEY ? [] : [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }]),
      // Verwaltung und Einlass nie in Suchmaschinen
      { source: "/(admin|einlass)/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default nextConfig;
