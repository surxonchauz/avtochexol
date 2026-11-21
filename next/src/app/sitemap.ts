import type { MetadataRoute } from "next";
import { entries, Article, getCollection } from "@/lib/strapi";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    { url: "https://avtochexol.uz", changeFrequency: "weekly", priority: 1 },
    { url: "https://avtochexol.uz/foto-albom", changeFrequency: "weekly", priority: 0.9 },
    { url: "https://avtochexol.uz/narxnoma", changeFrequency: "monthly", priority: 0.8 },
    { url: "https://avtochexol.uz/kalkulyator", changeFrequency: "monthly", priority: 0.8 },
    { url: "https://avtochexol.uz/biz-haqimizda", changeFrequency: "monthly", priority: 0.7 },
  ];

  try {
    const raw = await getCollection("articles?fields[0]=slug&fields[1]=publishedAt&pagination[pageSize]=100");
    const articles = entries<Article>(raw);
    return [
      ...staticPages,
      ...articles
        .filter((article) => article.slug)
        .map((article) => ({
          url: `https://avtochexol.uz/maqola/${article.slug}`,
          lastModified: article.publishedAt ? new Date(article.publishedAt) : undefined,
          changeFrequency: "monthly" as const,
          priority: 0.7,
        })),
    ];
  } catch {
    return staticPages;
  }
}
