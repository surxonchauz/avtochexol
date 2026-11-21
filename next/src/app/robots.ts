import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/business-admin/", "/api/"],
      },
    ],
    sitemap: "https://avtochexol.uz/sitemap.xml",
  };
}
