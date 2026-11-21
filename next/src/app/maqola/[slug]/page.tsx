import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import ArticleComments from "./comments";
import ShareButton from "./share-button";
import { Article, entry, getCollection, mediaUrl } from "@/lib/strapi";

type PageProps = { params: Promise<{ slug: string }> };

export const instant = false;

async function findArticle(slug: string): Promise<Article | null> {
  const decoded = decodeURIComponent(slug);
  const bySlug = await getCollection(
    `articles?populate=*&filters[slug][$eq]=${encodeURIComponent(decoded)}`,
  );
  if (bySlug.length) return entry<Article>(bySlug[0]);
  const byDocumentId = await getCollection(
    `articles?populate=*&filters[documentId][$eq]=${encodeURIComponent(decoded)}`,
  );
  return entry<Article>(byDocumentId[0]);
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await findArticle(slug);
  if (!article) return { title: "Maqola topilmadi — Avtochexol.uz" };
  const cover = mediaUrl(article.cover);
  return {
    title: `${article.title} — Avtochexol.uz`,
    description: article.excerpt ?? article.title,
    alternates: { canonical: `/maqola/${article.slug ?? slug}` },
    openGraph: {
      type: "article",
      locale: "uz_UZ",
      title: article.title,
      description: article.excerpt ?? article.title,
      url: `/maqola/${article.slug ?? slug}`,
      ...(cover ? { images: [{ url: cover, alt: article.title }] } : {}),
    },
  };
}

export default async function ArticlePage({ params }: PageProps) {
  const { slug } = await params;
  let article: Article | null;
  try {
    article = await findArticle(slug);
  } catch (error) {
    console.error("Maqolani Strapi’dan yuklab bo‘lmadi:", error);
    throw error;
  }
  if (!article) notFound();

  const cover = mediaUrl(article.cover);
  const id = article.documentId ?? String(article.id ?? "");

  return (
    <main className="article-page">
      <header className="article-topbar">
        <Link className="logo" href="/">AVTO<span>CHEXOL</span><small>.UZ</small></Link>
        <Link className="article-back" href="/">← Bosh sahifa</Link>
      </header>
      <article className="article-content">
        <Link href="/#maqola" className="article-back article-back-mobile">← Maqolalar</Link>
        <span className="eyebrow">AVTOCHEXOL.UZ · MAQOLA</span>
        <h1>{article.title}</h1>
        {article.excerpt && <p className="article-excerpt">{article.excerpt}</p>}
        <div className="article-meta">
          {article.publishedAt && (
            <time dateTime={article.publishedAt}>
              {new Intl.DateTimeFormat("uz-UZ", { dateStyle: "long" }).format(new Date(article.publishedAt))}
            </time>
          )}
          <ShareButton />
        </div>
        {cover && <Image className="article-cover" src={cover} alt={article.title} width={1600} height={900} unoptimized />}
        <div className="article-body">
          {(article.body ?? "").split(/\n{2,}/).filter(Boolean).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
        {article.slug && <div className="article-tags"><span>#avtochexol</span><span>#avtosalon</span></div>}
        <ArticleComments documentId={id} />
      </article>
      <footer className="article-footer">
        <Link href="/">AVTOCHEXOL.UZ</Link>
        <a href="tel:+998958049669">+998 95 804-96-69</a>
      </footer>
    </main>
  );
}
