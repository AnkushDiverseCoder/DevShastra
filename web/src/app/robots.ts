import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.SITE_URL ?? "http://localhost:3000";
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/internal", "/search", "/me", "/signin"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
