import { siteUrl } from "@/lib/mode";
import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  const site = siteUrl();
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/einlass", "/konto", "/bestellung", "/zahlung", "/warenkorb", "/api"] }], sitemap: `${site}/sitemap.xml` };
}
