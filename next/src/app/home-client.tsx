"use client";

import Link from "next/link";
import Image from "next/image";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  Article,
  entries,
  formatPrice,
  MarketItem,
  mediaUrl,
  Price,
  Project,
  SiteData,
} from "@/lib/strapi";

type Props = SiteData & { currentYear: number };
type CartLine = { item: MarketItem; quantity: number };
type DisplayProject = Project & { demoIndex?: number; isDemo?: boolean };
type DisplayArticle = Article & { demoIndex?: number; isDemo?: boolean };
type DisplayVideo = SiteData["videos"][number] & { demoIndex?: number; isDemo?: boolean };
type DisplayMarketItem = MarketItem & { demoIndex?: number; isDemo?: boolean };

const DEMO_VIDEO = "/avtochexol-demo.mp4";
const DEMO_IDEAS = [
  ["◉", "Jim salon", "Shumoizolyatsiya yo‘l shovqinini kamaytiradi — uzoq safarda ham o‘zingizni qulay his qilasiz."],
  ["▤", "O‘zingizga xos chexol", "Rang, tikuv va materialni tanlang. Salon ko‘rinishini didingizga moslaymiz."],
  ["◇", "Salon doim toza", "Suv o‘tkazmaydigan polik salonni yomg‘ir va kundalik changdan asraydi."],
  ["⌂", "Ustaxonada mahorat", "Har bir detal ehtiyotkorlik bilan tikiladi va avtomobilingizga mos o‘rnatiladi."],
  ["✳", "Mayda detallar", "Rul qoplamasi, eshik obshivkasi va salonning boshqa qismlarini ham yangilaymiz."],
] as const;

const DEMO_ARTICLES: DisplayArticle[] = [
  { id: 201, title: "Avtomobil salonini qanday asrash mumkin?", excerpt: "Chexol, polik va muntazam parvarish salon ko‘rinishini uzoq saqlaydi.", slug: "demo-salon-parvarishi", isDemo: true, demoIndex: 2 },
  { id: 202, title: "Shumoizolyatsiya safarda qanday yordam beradi?", excerpt: "Salon ichidagi shovqin va yo‘l ovozini kamaytirish haqida qisqacha.", slug: "demo-shumoizolyatsiya", isDemo: true, demoIndex: 0 },
  { id: 203, title: "Avtomobil uchun to‘g‘ri chexol tanlash", excerpt: "Material va tikuv turini avtomobilingiz hamda foydalanish uslubiga moslang.", slug: "demo-chexol-tanlash", isDemo: true, demoIndex: 1 },
];

const DEMO_MARKET_ITEMS: DisplayMarketItem[] = [
  { id: 301, title: "Tayyor salon poliki", kind: "product", description: "Avtomobil modeli bo‘yicha moslab beriladi.", price: "Kelishiladi", isDemo: true, demoIndex: 4 },
  { id: 302, title: "Chexol tikish xizmati", kind: "service", description: "Rang va materialni o‘zingiz tanlang.", price: "Kelishiladi", isDemo: true, demoIndex: 1 },
  { id: 303, title: "Salon yangilash paketi", kind: "package", description: "Shumoizolyatsiya va salon xizmatlari.", price: "Kelishiladi", isDemo: true, demoIndex: 0 },
  { id: 304, title: "Potolok matosini almashtirish", kind: "service", description: "Salon shiftiga yangi ko‘rinish.", price: "Kelishiladi", isDemo: true, demoIndex: 3 },
];
const DEMO_PROJECTS: DisplayProject[] = [
  { id: 401, title: "Shumoizolyatsiya", vehicle: { name: "Spark" }, isDemo: true, demoIndex: 0 },
  { id: 402, title: "Chexol", vehicle: { name: "Spark" }, isDemo: true, demoIndex: 1 },
  { id: 403, title: "Potolok", vehicle: { name: "Spark" }, isDemo: true, demoIndex: 2 },
  { id: 404, title: "Shumoizolyatsiya", vehicle: { name: "Damas" }, isDemo: true, demoIndex: 3 },
  { id: 405, title: "Chexol", vehicle: { name: "Damas" }, isDemo: true, demoIndex: 4 },
  { id: 406, title: "Potolok", vehicle: { name: "Damas" }, isDemo: true, demoIndex: 5 },
  { id: 407, title: "Shumoizolyatsiya", vehicle: { name: "Matiz" }, isDemo: true, demoIndex: 1 },
  { id: 408, title: "Chexol", vehicle: { name: "Matiz" }, isDemo: true, demoIndex: 4 },
];
const PROJECT_VEHICLES = ["Spark", "Damas", "Matiz", "Cobalt", "Gentra", "Labo", "Onix", "Tracker", "Tiko", "Nexia"];
const DEMO_COMPARISONS: DisplayProject[] = [
  { id: 411, title: "salon", vehicle: { name: "Gentra" }, isDemo: true, demoIndex: 0 },
  { id: 412, title: "chexol", vehicle: { name: "Cobalt" }, isDemo: true, demoIndex: 1 },
  { id: 413, title: "potolok", vehicle: { name: "Nexia" }, isDemo: true, demoIndex: 2 },
  { id: 414, title: "polik", vehicle: { name: "Matiz" }, isDemo: true, demoIndex: 4 },
  { id: 415, title: "chexol", vehicle: { name: "Spark" }, isDemo: true, demoIndex: 5 },
  { id: 416, title: "to‘liq salon", vehicle: { name: "Onix" }, isDemo: true, demoIndex: 3 },
];
const DEMO_VIDEOS: DisplayVideo[] = [
  { id: 501, title: "Chexol tikish jarayoni", description: "Ish jarayonidan lavhalar", videoUrl: DEMO_VIDEO, isDemo: true, demoIndex: 1 },
  { id: 502, title: "Salon shumoizolyatsiyasi", description: "Ustaxonadagi ish bosqichlari", videoUrl: DEMO_VIDEO, isDemo: true, demoIndex: 0 },
  { id: 503, title: "Tayyor salon", description: "Yakuniy natijaga nazar", videoUrl: DEMO_VIDEO, isDemo: true, demoIndex: 5 },
  { id: 504, title: "Oldin va keyin", description: "Salon yangilanishi", videoUrl: DEMO_VIDEO, isDemo: true, demoIndex: 2 },
];

function demoImage(index: number, before = false) {
  const palettes = [
    ["#34363a", "#f0f0f3", "#25272b"],
    ["#77777a", "#f4f4f6", "#414247"],
    ["#a6a6aa", "#f6f6f8", "#626369"],
    ["#45464a", "#efeff2", "#2e3034"],
    ["#c4c4c8", "#f7f7f9", "#85868c"],
    ["#68696e", "#f3f3f5", "#3b3d42"],
  ];
  const [shadow, light, leather] = palettes[index % palettes.length];
  const background = before ? "#c9c5bf" : light;
  const seat = before ? "#96938e" : leather;
  const cushion = before ? "#a19e99" : shadow;
  const seam = before ? "#665f58" : "#e2e2e5";
  const damage = before
    ? '<path d="m348 244 34 29-20 23 37 28-28 33" fill="none" stroke="#38342f" stroke-width="8" stroke-linecap="round"/><ellipse cx="293" cy="436" rx="42" ry="15" fill="#26231f" opacity=".3"/>'
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="${background}"/><stop offset=".62" stop-color="#f8f8fa"/><stop offset="1" stop-color="#a9abb0"/></linearGradient><linearGradient id="fade" x2="0" y2="1"><stop offset=".58" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#30333a" stop-opacity=".75"/></linearGradient><pattern id="stitch" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M0 0L44 44M44 0L0 44" stroke="${seam}" stroke-width="2" stroke-dasharray="7 7" opacity=".75"/></pattern></defs><rect width="800" height="600" fill="url(#bg)"/><ellipse cx="400" cy="565" rx="260" ry="21" fill="#24262b" opacity=".24"/><path d="M257 124q0-42 42-42h202q42 0 42 42v307q0 52-52 52H309q-52 0-52-52z" fill="${seat}"/><path d="M310 58q0-32 32-32h116q32 0 32 32v26H310z" fill="${seat}"/><path d="M210 418q0-46 46-46h330q46 0 46 46v42q0 46-46 46H256q-46 0-46-46z" fill="${cushion}"/><path d="M257 124q0-42 42-42h202q42 0 42 42v307q0 52-52 52H309q-52 0-52-52zM310 58q0-32 32-32h116q32 0 32 32v26H310zM210 418q0-46 46-46h330q46 0 46 46v42q0 46-46 46H256q-46 0-46-46z" fill="url(#stitch)"/>${damage}<rect width="800" height="600" fill="url(#fade)"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function videoEmbedUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.hostname === "youtu.be") {
      return `https://www.youtube-nocookie.com/embed/${url.pathname.slice(1)}`;
    }
    if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
      const pathParts = url.pathname.split("/").filter(Boolean);
      const id = url.searchParams.get("v") ??
        (["embed", "shorts", "live"].includes(pathParts[0]) ? pathParts[1] : undefined);
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : undefined;
    }
    if (url.hostname === "vimeo.com" || url.hostname === "www.vimeo.com") {
      const pathParts = url.pathname.split("/").filter(Boolean);
      const id = pathParts[pathParts.length - 1];
      return id ? `https://player.vimeo.com/video/${id}` : undefined;
    }
  } catch {
    return undefined;
  }
}

function youtubeThumbnail(value: string) {
  try {
    const url = new URL(value);
    let id: string | undefined;

    if (url.hostname === "youtu.be") {
      id = url.pathname.slice(1).split("/")[0];
    } else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
      const pathParts = url.pathname.split("/").filter(Boolean);
      id = url.searchParams.get("v") ??
        (["embed", "shorts", "live"].includes(pathParts[0]) ? pathParts[1] : undefined);
    }

    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : undefined;
  } catch {
    return undefined;
  }
}

function isShortVideoUrl(value: string) {
  try {
    const url = new URL(value);
    return url.pathname.includes("/shorts/");
  } catch {
    return false;
  }
}

function safeVideoUrl(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
      return url.pathname.startsWith("/avtochexol-demo.mp4")
        ? "/avtochexol-demo.mp4"
        : undefined;
    }
    return url.href;
  } catch {
    return value.startsWith("/") ? value : undefined;
  }
}

function documentId(item: { documentId?: string; id?: number }) {
  return item.documentId ?? String(item.id ?? "");
}

function SocialIcon({ platform }: { platform: "instagram" | "telegram" | "youtube" }) {
  if (platform === "instagram") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="18" cy="6" r="1.25" fill="currentColor" />
      </svg>
    );
  }
  if (platform === "telegram") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m21 3-3.2 18-6.1-5.2-3.3 3.1.6-5.5L19 5.2 7.3 13.1l-5.1-1.8L21 3Z" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 23.5 12a31 31 0 0 0-.5-4.8ZM9.7 15.3V8.7l5.8 3.3-5.8 3.3Z" fill="currentColor" />
    </svg>
  );
}

function CarPlaceholder() {
  return (
    <svg className="vehicle-render" viewBox="0 0 300 120" role="img" aria-label="Avtomobil rasmi yuklanmagan">
      <defs>
        <linearGradient id="placeholder-car" x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#f0f1f3" />
          <stop offset="1" stopColor="#c7c9ce" />
        </linearGradient>
      </defs>
      <path d="M20 88 30 62q10-22 50-24l50-4q30-20 70 0l55 6q30 8 27 48Z" fill="url(#placeholder-car)" stroke="#a8abb2" strokeWidth="2" />
      <path d="m95 40 35-4q20-18 45 0l25 4Z" fill="#86868b" opacity=".6" />
      <circle cx="78" cy="90" r="17" fill="#1d1d1f" stroke="#fff" strokeWidth="4" />
      <circle cx="226" cy="90" r="17" fill="#1d1d1f" stroke="#fff" strokeWidth="4" />
    </svg>
  );
}

function PriceLabel({ price }: { price: Price }) {
  if (price.priceType === "quote") return <>Kelishiladi</>;
  if (price.priceType === "not-set") return <>Aniqlanmoqda</>;
  const amount = formatPrice(price.amount);
  return <>{price.priceType === "from" ? "dan " : ""}{amount}</>;
}

function BeforeAfter({ project }: { project: DisplayProject }) {
  const [split, setSplit] = useState(50);
  const before = project.isDemo ? demoImage(project.demoIndex ?? 0, true) : mediaUrl(project.beforeImage);
  const after = project.isDemo ? demoImage(project.demoIndex ?? 0) : mediaUrl(project.afterImage);
  if (!after) return <div className="media-placeholder"><span>Keyin rasmi yuklanmagan</span></div>;

  return (
    <div className="before-after">
      {before ? (
        <Image className="before-image" src={before} alt={`${project.title} — oldin`} width={1200} height={900} unoptimized />
      ) : (
        <div className="before-empty">Oldin rasmi yuklanmagan</div>
      )}
      <div className="after-image" style={{ clipPath: `inset(0 0 0 ${split}%)` }}>
        <Image src={after} alt={`${project.title} — keyin`} width={1200} height={900} unoptimized />
      </div>
      <span className="ba-tag ba-before">Oldin</span>
      <span className="ba-tag ba-after">Keyin</span>
      <span className="ba-divider" style={{ left: `${split}%` }} />
      <input
        aria-label={`${project.title}: oldin va keyin rasmlarini solishtirish`}
        type="range"
        min="0"
        max="100"
        value={split}
        onChange={(event) => setSplit(Number(event.target.value))}
      />
    </div>
  );
}

function MarketCard({
  item,
  onAdd,
  onOpen,
  demo = false,
}: {
  item: MarketItem;
  onAdd: (item: MarketItem) => void;
  onOpen: (item: MarketItem) => void;
  demo?: boolean;
}) {
  const displayItem = item as DisplayMarketItem;
  const image = demo
    ? demoImage(displayItem.demoIndex ?? 0)
    : mediaUrl(item.cover);
  return (
    <article className="market-card">
      <button
        type="button"
        className="market-image"
        onClick={() => onOpen(item)}
        aria-label={`${item.title} rasmlarini ko‘rish`}
      >
        {image ? <Image src={image} alt={item.title} width={1200} height={900} unoptimized /> : <span>AVTOCHEXOL</span>}
        <span className="kind-tag">
          {item.kind === "package" ? "Paket" : item.kind === "service" ? "Xizmat" : "Mahsulot"}
        </span>
        {demo && <span className="demo-label">NAMUNA</span>}
      </button>
      <div className="market-copy">
        <h3>{item.title}</h3>
        {item.description && <p>{item.description}</p>}
        <div className="market-buy">
          <strong>{formatPrice(item.price)}</strong>
          {demo ? (
            <a className="button button-small" href="tel:+998958049669">Bog‘lanish</a>
          ) : (
            <button type="button" className="button button-small" disabled={item.isAvailable === false} onClick={() => onAdd(item)}>
              {item.isAvailable === false ? "Mavjud emas" : "Savatga"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function ArticleCard({ article, demo = false }: { article: Article; demo?: boolean }) {
  const displayArticle = article as DisplayArticle;
  const cover = demo ? demoImage(displayArticle.demoIndex ?? 0) : mediaUrl(article.cover);
  const content = (
    <>
      <div className="article-image">
        {cover ? <Image src={cover} alt={article.title} width={1200} height={675} unoptimized /> : <span>AVTOCHEXOL.UZ</span>}
        {demo && <span className="demo-label">NAMUNA</span>}
      </div>
      <div className="article-copy">
        <span className="eyebrow">{demo ? "DEMO MAQOLA" : "FOYDALI MAQOLA"}</span>
        <h3>{article.title}</h3>
        {article.excerpt && <p>{article.excerpt}</p>}
        <span className="read-more">{demo ? "Maqola tez orada" : <>Batafsil o‘qish <span aria-hidden="true">→</span></>}</span>
      </div>
    </>
  );
  if (demo) return <article className="article-card article-demo">{content}</article>;
  return (
    <Link
      className="article-card"
      href={`/maqola/${encodeURIComponent(article.slug ?? documentId(article))}`}
    >
      {content}
    </Link>
  );
}

export default function HomeClient({
  vehicles,
  projects,
  articles,
  videos,
  marketItems,
  unavailable,
  currentYear,
}: Props) {
  const [vehicleId, setVehicleId] = useState("");
  const [selectedPrices, setSelectedPrices] = useState<number[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [marketModalId, setMarketModalId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [orderState, setOrderState] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [projectFilter, setProjectFilter] = useState("Hammasi");
  const [visibleProjectCount, setVisibleProjectCount] = useState(8);
  const [allProjects, setAllProjects] = useState(projects);
  const [projectPage, setProjectPage] = useState(1);
  const [hasMoreProjects, setHasMoreProjects] = useState(projects.length === 20);
  const [isLoadingProjects, setIsLoadingProjects] = useState(false);
  const [projectLoadError, setProjectLoadError] = useState("");
  const [galleryProjectId, setGalleryProjectId] = useState<string | null>(null);
  const [comparisonModalId, setComparisonModalId] = useState<string | null>(null);
  const [videoModalId, setVideoModalId] = useState<string | null>(null);
  const [videoOrientations, setVideoOrientations] = useState<Record<string, "short" | "long">>({});
  const [cartHydrated, setCartHydrated] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeIdea, setActiveIdea] = useState(0);
  const [socialsOpen, setSocialsOpen] = useState(false);
  const [activeStory, setActiveStory] = useState<string | null>(null);
  const [dailyVisitors, setDailyVisitors] = useState(0);
  const [pageViews, setPageViews] = useState(0);
  const [hostHits, setHostHits] = useState(0);
  const statsRecorded = useRef(false);

  useEffect(() => {
    if (statsRecorded.current) return;
    statsRecorded.current = true;

    try {
      const today = new Date().toISOString().slice(0, 10);
      const visitorKey = "avtochexol:visitor-id";
      const dailyKey = `avtochexol:daily-visitors:${today}`;
      const pageViewsKey = "avtochexol:page-views";
      const hitsKey = "avtochexol:host-hits";

      let visitorId = localStorage.getItem(visitorKey);
      if (!visitorId) {
        visitorId = typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem(visitorKey, visitorId);
      }

      const dailyIds = JSON.parse(localStorage.getItem(dailyKey) ?? "[]") as string[];
      if (!dailyIds.includes(visitorId)) {
        dailyIds.push(visitorId);
        localStorage.setItem(dailyKey, JSON.stringify(dailyIds));
      }

      const nextPageViews = Number(localStorage.getItem(pageViewsKey) ?? "0") + 1;
      const nextHostHits = Number(localStorage.getItem(hitsKey) ?? "0") + 1;
      localStorage.setItem(pageViewsKey, String(nextPageViews));
      localStorage.setItem(hitsKey, String(nextHostHits));

      queueMicrotask(() => {
        setDailyVisitors(dailyIds.length);
        setPageViews(nextPageViews);
        setHostHits(nextHostHits);
      });
    } catch {
      queueMicrotask(() => {
        setDailyVisitors(0);
        setPageViews(0);
        setHostHits(0);
      });
    }
  }, []);

  const selectedVehicle = vehicles.find((vehicle) => documentId(vehicle) === vehicleId) ?? vehicles[0];
  const vehiclePrices = useMemo(() => selectedVehicle?.prices ?? [], [selectedVehicle]);
  const displayProjects = useMemo<DisplayProject[]>(() => [
    ...allProjects,
    ...DEMO_PROJECTS.slice(0, Math.max(0, 8 - allProjects.length)),
  ], [allProjects]);

  useEffect(() => {
    setVisibleProjectCount(8);
  }, [projectFilter]);

  async function showMoreProjects() {
    if (isLoadingProjects) return;
    setProjectLoadError("");

    const remainingInMemory = filteredProjects.length - visibleProjectCount;
    if (remainingInMemory > 0) {
      setVisibleProjectCount((count) => count + 8);
      return;
    }

    if (!hasMoreProjects) return;

    setIsLoadingProjects(true);
    try {
      const nextPage = projectPage + 1;
      const response = await fetch(`/api/projects?page=${nextPage}`);
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error("Ishlarni yuklab bo‘lmadi.");
      if (
        typeof payload !== "object" ||
        payload === null ||
        !("projects" in payload) ||
        !Array.isArray(payload.projects)
      ) throw new Error("Ishlar javobining formati noto‘g‘ri.");

      const nextProjects = entries<Project>(payload.projects);
      setAllProjects((current) => [...current, ...nextProjects]);
      setProjectPage(nextPage);
      setHasMoreProjects(nextProjects.length === 20);
      setVisibleProjectCount((count) => count + 8);
    } catch (loadError) {
      setProjectLoadError(
        loadError instanceof Error ? loadError.message : "Ishlarni yuklab bo‘lmadi.",
      );
    } finally {
      setIsLoadingProjects(false);
    }
  }
  const displayArticles = articles.length
    ? articles
    : DEMO_ARTICLES;
  const displayVideos = videos.length
    ? videos
    : DEMO_VIDEOS;
  const displayMarketItems = marketItems.length
    ? marketItems
    : DEMO_MARKET_ITEMS;
  const firstProject = allProjects[0];
  const firstArticle = displayArticles[0];
  const firstVideo = displayVideos[0];
  const firstMarketItem = displayMarketItems[0];
  const projectStoryImage = firstProject
    ? mediaUrl(firstProject.afterImage) ?? demoImage(0)
    : demoImage(0);
  const marketStoryImage = firstMarketItem
    ? ((firstMarketItem as DisplayMarketItem).isDemo
      ? demoImage((firstMarketItem as DisplayMarketItem).demoIndex ?? 0)
      : mediaUrl(firstMarketItem.cover) ??
        mediaUrl(firstMarketItem.images?.[0]) ??
        demoImage(0))
    : demoImage(0);
  const articleStoryImage = firstArticle
    ? ((firstArticle as DisplayArticle).isDemo
      ? demoImage((firstArticle as DisplayArticle).demoIndex ?? 0)
      : mediaUrl(firstArticle.cover) ?? demoImage(0))
    : demoImage(0);
  const videoStoryImage = firstVideo
    ? ((firstVideo as DisplayVideo).isDemo
      ? demoImage((firstVideo as DisplayVideo).demoIndex ?? 0)
      : mediaUrl(firstVideo.thumbnail) ??
        (safeVideoUrl(mediaUrl(firstVideo.video) ?? firstVideo.videoUrl)
          ? youtubeThumbnail(safeVideoUrl(mediaUrl(firstVideo.video) ?? firstVideo.videoUrl) ?? "")
          : undefined) ??
        demoImage(0))
    : demoImage(0);
  const firstArticleUrl = firstArticle
    ? `/maqola/${encodeURIComponent(firstArticle.slug ?? documentId(firstArticle))}`
    : "/#maqola";
  useEffect(() => {
    if (cartHydrated) return;
    try {
      const savedName = localStorage.getItem("avtochexol:customer-name") ?? "";
      const savedPhone = localStorage.getItem("avtochexol:customer-phone") ?? "";
      const savedCart = JSON.parse(localStorage.getItem("avtochexol:market-cart") ?? "[]") as Array<{
        documentId: string;
        quantity: number;
      }>;
      const restoredCart = savedCart.flatMap((saved) => {
        const item = displayMarketItems.find((entry) => documentId(entry) === saved.documentId);
        return item && Number.isInteger(saved.quantity) && saved.quantity > 0
          ? [{ item, quantity: Math.min(saved.quantity, 50) }]
          : [];
      });
      queueMicrotask(() => {
        setCustomerName(savedName);
        setPhone(savedPhone);
        setCart(restoredCart);
        setCartHydrated(true);
      });
    } catch {
      // A broken localStorage value should not prevent the store from loading.
      queueMicrotask(() => setCartHydrated(true));
    }
  }, [displayMarketItems, cartHydrated]);
  useEffect(() => {
    if (!cartHydrated) return;
    try {
      localStorage.setItem("avtochexol:market-cart", JSON.stringify(cart.map((line) => ({
        documentId: documentId(line.item),
        quantity: line.quantity,
      }))));
      localStorage.setItem("avtochexol:customer-name", customerName);
      localStorage.setItem("avtochexol:customer-phone", phone);
    } catch {
      // Storage may be unavailable in private or restricted browser modes.
    }
  }, [cart, customerName, phone, cartHydrated]);
  const filteredProjects = useMemo(
    () => projectFilter === "Hammasi"
      ? displayProjects
      : displayProjects.filter((project) => project.vehicle?.name === projectFilter),
    [projectFilter, displayProjects],
  );
  const visibleProjects = filteredProjects.slice(0, visibleProjectCount);
  const galleryProject = filteredProjects.find(
    (project) => documentId(project) === galleryProjectId,
  );
  const galleryIndex = galleryProject
    ? filteredProjects.findIndex((project) => documentId(project) === galleryProjectId)
    : -1;
  const uploadedComparisonProjects = projects.filter(
    (project) =>
      (Boolean(mediaUrl(project.beforeImage)) && Boolean(mediaUrl(project.afterImage))),
  );
  const comparisonProjects = uploadedComparisonProjects.length
    ? uploadedComparisonProjects
    : DEMO_COMPARISONS;
  const firstComparison = comparisonProjects[0];
  const firstComparisonDisplay = firstComparison as DisplayProject;
  const comparisonStoryImage = firstComparison
    ? (firstComparisonDisplay.isDemo
      ? demoImage(firstComparisonDisplay.demoIndex ?? 0)
      : mediaUrl(firstComparisonDisplay.afterImage) ?? demoImage(0))
    : demoImage(0);
  const comparisonModalProject = comparisonProjects.find(
    (project) => documentId(project) === comparisonModalId,
  );
  const videoModal = displayVideos.find((video) => documentId(video) === videoModalId);
  const videoModalDemo = videoModal && (videoModal as DisplayVideo).isDemo === true;
  const videoModalSrc = videoModal
    ? videoModalDemo
      ? DEMO_VIDEO
      : safeVideoUrl(mediaUrl(videoModal.video) ?? videoModal.videoUrl)
    : undefined;
  const videoModalEmbed = videoModalSrc && videoModal && !videoModalDemo && !mediaUrl(videoModal.video)
    ? videoEmbedUrl(videoModalSrc)
    : undefined;
  const videoModalShort = Boolean(
    videoModal &&
    (isShortVideoUrl(videoModalSrc ?? "") ||
      videoOrientations[documentId(videoModal)] === "short"),
  );
  const marketModal = displayMarketItems.find(
    (item) => documentId(item) === marketModalId,
  );
  const marketModalImages = marketModal
    ? ((marketModal as DisplayMarketItem).isDemo
      ? [demoImage((marketModal as DisplayMarketItem).demoIndex ?? 0)]
      : [
        ...((marketModal.images ?? [])
          .map((image) => mediaUrl(image))
          .filter((url): url is string => Boolean(url))),
        ...(mediaUrl(marketModal.cover) ? [mediaUrl(marketModal.cover) as string] : []),
      ].filter((url, index, urls) => urls.indexOf(url) === index))
    : [];
  const projectTypes = [
    "Hammasi",
    ...Array.from(new Set([
      ...PROJECT_VEHICLES,
      ...displayProjects.map((project) => project.vehicle?.name).filter((name): name is string => Boolean(name)),
    ])),
  ];
  const cartTotal = useMemo(
    () => cart.reduce((total, line) => total + Number(line.item.price) * line.quantity, 0),
    [cart],
  );
  const priceTotal = useMemo(
    () => selectedPrices.reduce((total, index) => {
      const amount = Number(vehiclePrices[index]?.amount);
      return total + (Number.isFinite(amount) ? amount : 0);
    }, 0),
    [selectedPrices, vehiclePrices],
  );
  const vehicleImage = mediaUrl(selectedVehicle?.image);
  useEffect(() => {
    if (!galleryProjectId && !comparisonModalId && !videoModalId && !marketModalId && !cartOpen && !activeStory) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setGalleryProjectId(null);
        setComparisonModalId(null);
        setVideoModalId(null);
        setMarketModalId(null);
        setCartOpen(false);
        setActiveStory(null);
      }
      if (galleryProjectId && filteredProjects.length > 1 && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        const offset = event.key === "ArrowRight" ? 1 : -1;
        const nextIndex = (galleryIndex + offset + filteredProjects.length) % filteredProjects.length;
        setGalleryProjectId(documentId(filteredProjects[nextIndex]));
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [galleryProjectId, galleryIndex, filteredProjects, comparisonModalId, videoModalId, marketModalId, cartOpen, activeStory]);

  useEffect(() => {
    if (!socialsOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSocialsOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [socialsOpen]);

  function moveGallery(offset: number) {
    if (!filteredProjects.length || galleryIndex < 0) return;
    const nextIndex = (galleryIndex + offset + filteredProjects.length) % filteredProjects.length;
    setGalleryProjectId(documentId(filteredProjects[nextIndex]));
  }

  function chooseVehicle(value: string) {
    setVehicleId(value);
    setSelectedPrices([]);
  }

  function togglePrice(index: number) {
    setSelectedPrices((current) =>
      current.includes(index) ? current.filter((entry) => entry !== index) : [...current, index],
    );
  }

  function addToCart(item: MarketItem) {
    setCart((current) => {
      const id = documentId(item);
      const existing = current.find((line) => documentId(line.item) === id);
      return existing
        ? current.map((line) =>
            documentId(line.item) === id ? { ...line, quantity: line.quantity + 1 } : line,
          )
        : [...current, { item, quantity: 1 }];
    });
    setOrderState("");
    setCartOpen(true);
  }

  function changeQuantity(item: MarketItem, delta: number) {
    setCart((current) =>
      current
        .map((line) =>
          documentId(line.item) === documentId(item)
            ? { ...line, quantity: line.quantity + delta }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cart.length) return;
    setIsSending(true);
    setOrderState("");
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          phone,
          note: orderNote,
          items: cart.map((line) => ({
            documentId: documentId(line.item),
            quantity: line.quantity,
          })),
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof payload === "object" && payload !== null && "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Buyurtmani yuborib bo‘lmadi. Ma’lumotlarni tekshirib qayta urinib ko‘ring.";
        throw new Error(message);
      }
      setCart([]);
      setCustomerName("");
      setOrderNote("");
      setOrderState("Buyurtmangiz yuborildi. Tez orada siz bilan bog‘lanamiz.");
    } catch (error) {
      setOrderState(error instanceof Error ? error.message : "Buyurtmani yuborib bo‘lmadi.");
    } finally {
      setIsSending(false);
    }
  }

  const storyDetails: Record<string, { label: string; title: string; text: string; image: string; href: string; external?: boolean }> = {
    project: {
      label: "Eng oxirgi bajarilgan ish",
      title: firstProject ? `${firstProject.vehicle?.name ?? "Avtomobil"} — ${firstProject.title}` : "Bajarilgan ishlar",
      text: firstProject?.description ?? "Ustaxonamizdagi eng so‘nggi bajarilgan ish.",
      image: projectStoryImage,
      href: "/foto-albom",
    },
    market: {
      label: "Eng oxirgi market",
      title: firstMarketItem?.title ?? "Market",
      text: firstMarketItem?.description ?? "Eng so‘nggi mahsulot yoki xizmat.",
      image: marketStoryImage,
      href: "/#market",
    },
    comparison: {
      label: "Eng oxirgi natija",
      title: firstComparison ? `${firstComparison.vehicle?.name ?? "Avtomobil"} — ${firstComparison.title}` : "Oldin va keyin",
      text: "Ishdan oldin va keyingi ko‘rinishni solishtiring.",
      image: comparisonStoryImage,
      href: "/#oldin-keyin",
    },
    article: {
      label: "Eng oxirgi maqola",
      title: firstArticle?.title ?? "Maqolalar",
      text: firstArticle?.excerpt ?? "Avtosalon parvarishi va xizmatlar haqida foydali maqola.",
      image: articleStoryImage,
      href: firstArticleUrl,
    },
    vlog: {
      label: "Eng oxirgi vlog",
      title: firstVideo?.title ?? "Avtochexol vlog",
      text: firstVideo?.description ?? "Ustaxona ishlaridan eng so‘nggi video.",
      image: videoStoryImage,
      href: "https://youtube.com/@avtochexoluz",
      external: true,
    },
    video: {
      label: "Eng oxirgi video",
      title: firstVideo?.title ?? "Videolar",
      text: firstVideo?.description ?? "Avtochexol ustaxonasidagi eng so‘nggi video.",
      image: videoStoryImage,
      href: "/#video",
    },
  };
  const activeStoryDetails = activeStory ? storyDetails[activeStory] : null;

  return (
    <>
      <header className="site-header">
        <a className="logo" href="#top" aria-label="Avtochexol bosh sahifasi">
          AVTO<span>CHEXOL</span><small>.UZ</small>
        </a>
        <button
          type="button"
          className="menu-toggle"
          aria-expanded={mobileMenuOpen}
          aria-label="Menyuni ochish"
          onClick={() => setMobileMenuOpen((open) => !open)}
        >
          ☰
        </button>
        <nav className={mobileMenuOpen ? "main-nav nav-open" : "main-nav"}>
          <a href="#narx" onClick={() => setMobileMenuOpen(false)}>Narxlar</a>
          <a href="#ish" onClick={() => setMobileMenuOpen(false)}>Ishlarimiz</a>
          <Link href="/foto-albom" onClick={() => setMobileMenuOpen(false)}>Fotoalbom</Link>
          <Link href="/biz-haqimizda" onClick={() => setMobileMenuOpen(false)}>Biz haqimizda</Link>
          <a href="#maqola" onClick={() => setMobileMenuOpen(false)}>Maqolalar</a>
          <a href="#market" onClick={() => setMobileMenuOpen(false)}>Market</a>
          <a href="#aloqa" onClick={() => setMobileMenuOpen(false)}>Aloqa</a>
        </nav>
        <a className="header-call" href="tel:+998958049669">☎ <span>Qo‘ng‘iroq</span></a>
      </header>

      <main id="top">
        {unavailable.length > 0 && (
          <div className="api-notice" role="status">
            Ayrim bo‘limlar hozir ko‘rinmayapti. Strapi API va Public `find` ruxsatlarini tekshiring.
          </div>
        )}

        <nav className="story-strip" aria-label="Asosiy bo‘limlar">
          <button type="button" className="story-link story-project" onClick={() => setActiveStory("project")} aria-label="Eng oxirgi bajarilgan ish">
            <span className="story-ring">
              <Image className="story-avatar" src={projectStoryImage} alt="" width={160} height={160} unoptimized />
            </span>
          </button>
          <button type="button" className="story-link story-market" onClick={() => setActiveStory("market")} aria-label="Eng oxirgi market mahsuloti">
            <span className="story-ring">
              <Image className="story-avatar" src={marketStoryImage} alt="" width={160} height={160} unoptimized />
            </span>
          </button>
          <button type="button" className="story-link story-comparison" onClick={() => setActiveStory("comparison")} aria-label="Eng oxirgi oldin va keyin taqqoslashi">
            <span className="story-ring">
              <Image className="story-avatar" src={comparisonStoryImage} alt="" width={160} height={160} unoptimized />
            </span>
          </button>
          <button type="button" className="story-link story-article" onClick={() => setActiveStory("article")} aria-label="Eng oxirgi maqola">
            <span className="story-ring">
              <Image className="story-avatar" src={articleStoryImage} alt="" width={160} height={160} unoptimized />
            </span>
          </button>
          <button type="button" className="story-link story-vlog" onClick={() => setActiveStory("vlog")} aria-label="Eng oxirgi vlog">
            <span className="story-ring">
              <Image className="story-avatar" src={videoStoryImage} alt="" width={160} height={160} unoptimized />
            </span>
          </button>
          <button type="button" className="story-link story-video" onClick={() => setActiveStory("video")} aria-label="Eng oxirgi video">
            <span className="story-ring">
              <Image className="story-avatar" src={videoStoryImage} alt="" width={160} height={160} unoptimized />
            </span>
          </button>
        </nav>

        <section className="hero-section">
          <div className="hero-content">
            <span className="eyebrow">AVTOSALON USTAXONASI · ANGOR</span>
            <h1>Avtosalon,<br /><em>yangidek</em> sokin va chiroyli.</h1>
            <p>
              Shumoizolyatsiya, chexol, potolok va salon poliki — Spark’dan Nexia’gacha.
              Narxlar oldindan ochiq.
            </p>
            <div className="hero-actions">
              <a className="button" href="#narx">Narxlarni ko‘rish</a>
              <a className="button button-outline" href="tel:+998958049669">Yozilish</a>
            </div>
            <div className="hero-facts">
              <span><b>01</b> Sifatli materiallar</span>
              <span><b>02</b> Ochiq narxnoma</span>
              <span><b>03</b> Kafolatli xizmat</span>
            </div>
          </div>
          <div className="hero-art">
            <div className="hero-idea" aria-live="polite">
              <span className="idea-icon" aria-hidden="true">{DEMO_IDEAS[activeIdea][0]}</span>
              <span className="eyebrow">USTAXONADAN MASLAHAT</span>
              <h2>{DEMO_IDEAS[activeIdea][1]}</h2>
              <p>{DEMO_IDEAS[activeIdea][2]}</p>
              <div className="idea-dots" aria-label="Maslahatlarni tanlash">
                {DEMO_IDEAS.map((idea, index) => (
                  <button
                    type="button"
                    key={idea[1]}
                    className={index === activeIdea ? "idea-dot idea-dot-active" : "idea-dot"}
                    aria-label={`${idea[1]} maslahatini ko‘rsatish`}
                    aria-pressed={index === activeIdea}
                    onClick={() => setActiveIdea(index)}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="narx" className="section section-white">
          <div className="section-heading heading-inline">
            <div>
              <span className="eyebrow">01 · NARXLAR</span>
              <h2>Narxnoma</h2>
              <p>Avtomobilni tanlang, kerakli xizmatlarni belgilang — jami narx o‘zi hisoblanadi.</p>
            </div>
            <Link className="button button-outline button-small" href="/narxnoma">
              To‘liq narxnoma · PDF
            </Link>
          </div>
          {vehicles.length > 0 ? (
            <div className="pricing-layout">
              <div className="vehicle-tabs" role="tablist" aria-label="Avtomobilni tanlang">
                {vehicles.map((vehicle) => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedVehicle ? documentId(vehicle) === documentId(selectedVehicle) : false}
                    className={selectedVehicle && documentId(vehicle) === documentId(selectedVehicle) ? "vehicle-tab vehicle-tab-active" : "vehicle-tab"}
                    key={documentId(vehicle)}
                    onClick={() => chooseVehicle(documentId(vehicle))}
                  >
                    {vehicle.name}
                  </button>
                ))}
              </div>
              <div className="pricing-layout-inner">
              <div className="vehicle-card">
                {vehicleImage ? (
                  <Image
                    className="vehicle-render"
                    src={vehicleImage}
                    alt={`${selectedVehicle?.name ?? "Avtomobil"} rasmi`}
                    width={420}
                    height={250}
                    unoptimized
                  />
                ) : (
                  <CarPlaceholder />
                )}
                <h3>{selectedVehicle?.name ?? "Avtomobil"}</h3>
                <small>{selectedVehicle?.vehicleType?.name ?? "Avtomobil modeli"}</small>
                <p>Full Premium: <strong>{formatPrice(vehiclePrices.find((price) => price.service?.slug === "full-premium")?.amount)}</strong></p>
              </div>
              <div>
              <div className="price-table">
                {vehiclePrices.map((price, index) => {
                  const amount = Number(price.amount);
                  const selectable = Number.isFinite(amount) && amount > 0;
                  return (
                    <label className="price-row" key={`${price.service?.slug ?? price.service?.name}-${index}`}>
                      <span className="price-check">
                        <input
                          type="checkbox"
                          checked={selectedPrices.includes(index)}
                          disabled={!selectable}
                          onChange={() => togglePrice(index)}
                        />
                      </span>
                      <span className="price-name">
                        <strong>{price.service?.name ?? "Xizmat"}</strong>
                        {price.note && <small>{price.note}</small>}
                      </span>
                      <b className="price-value"><PriceLabel price={price} /></b>
                    </label>
                  );
                })}
                {vehiclePrices.length === 0 && (
                  <p className="empty-state">Bu avtomobil uchun narxlar hali kiritilmagan.</p>
                )}
                <div className="price-total">
                  <span>Tanlangan xizmatlar jami</span>
                  <strong>{selectedPrices.length ? formatPrice(priceTotal) : "0 so‘m"}</strong>
                  <a className="button button-small" href="tel:+998958049669">Buyurtma berish</a>
                </div>
              </div>
              <p className="price-note">* Narx avtomobil holati, material turi va ish hajmiga qarab o‘zgarishi mumkin. Aniq narx uchun qo‘ng‘iroq qiling: <a href="tel:+998958049669">+998 95 804-96-69</a></p>
              </div>
              </div>
            </div>
          ) : (
            <p className="empty-state">Narxnoma hozircha yuklanmadi. Keyinroq qayta urinib ko‘ring.</p>
          )}
        </section>

        <section id="ish" className="section section-dark">
          <div className="section-heading section-heading-dark">
            <span className="eyebrow">02 · PORTFOLIO</span>
            <h2>Bajargan ishlarimiz</h2>
            <p>Mashina turi bo‘yicha tanlang va oldin/keyin natijasini solishtiring.</p>
          </div>
          {projectTypes.length > 1 && (
            <div className="filter-tabs" role="group" aria-label="Avtomobil turi bo‘yicha saralash">
              {projectTypes.map((type) => (
                <button
                  type="button"
                  className={projectFilter === type ? "filter-active" : ""}
                  key={type}
                  onClick={() => {
                    setProjectFilter(type);
                    setVisibleProjectCount(8);
                  }}
                >
                  {type}
                </button>
              ))}
            </div>
          )}
          <div className="project-grid">
            {visibleProjects.map((project, index) => {
              const isDemo = project.isDemo === true;
              const image = isDemo
                ? demoImage(project.demoIndex ?? index)
                : mediaUrl(project.afterImage) ?? demoImage(index);
              return (
                <article className="project-card" key={documentId(project)}>
                  <button
                    type="button"
                    className="project-preview"
                    onClick={() => setGalleryProjectId(documentId(project))}
                    aria-label={`${project.vehicle?.name ?? "Avtomobil"} — ${project.title}, kattalashtirish`}
                  >
                    <Image src={image} alt={project.title} width={1200} height={900} unoptimized />
                    <span className="project-caption">
                      {project.vehicle?.name ?? "Avtomobil"} — {project.title}
                    </span>
                    <span className="project-open" aria-hidden="true">↗</span>
                  </button>
                  <div className="project-social-actions" aria-label="Ishha qisqa amallar">
                    <span title="Mashina ko‘rish">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M5 16h14l-1.4-5.1a2.4 2.4 0 0 0-2.3-1.7H8.7a2.4 2.4 0 0 0-2.3 1.7L5 16Z" />
                        <path d="M7 16v2.2M17 16v2.2M5.8 13h12.4" />
                        <circle cx="8" cy="16.8" r="1.7" />
                        <circle cx="16" cy="16.8" r="1.7" />
                      </svg>
                    </span>
                    <span title="Bajarilgan ish">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="12" cy="12" r="8" />
                        <circle cx="12" cy="12" r="2" />
                        <path d="M12 4v3M20 12h-3M12 20v-3M4 12h3" />
                        <path d="M15.5 8.5 12 12" />
                      </svg>
                    </span>
                    <span title="Kattalashtirish">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
          {filteredProjects.length === 0 && (
            <p className="project-empty">Bu avtomobil bo‘yicha bajarilgan ishlar hozircha qo‘shilmagan.</p>
          )}
          {(filteredProjects.length > visibleProjects.length ||
            (projectFilter !== "Hammasi" && hasMoreProjects)) && (
            <button
              type="button"
              className="show-more-projects"
              onClick={() => void showMoreProjects()}
              disabled={isLoadingProjects}
            >
              {isLoadingProjects ? "Yuklanmoqda…" : "Yana ko‘rsatish"}
            </button>
          )}
          {projectLoadError && <p className="project-empty" role="alert">{projectLoadError}</p>}
        </section>

        <section id="oldin-keyin" className="section section-soft comparison-section">
          <div className="section-heading">
            <span className="eyebrow">03 · NATIJA</span>
            <h2>Oldin va keyin</h2>
            <p>Har bir kartada chiziqni surib solishtiring, ikonani bosib kattalashtiring.</p>
          </div>
          {comparisonProjects.length ? (
            <div className="comparison-grid">
              {comparisonProjects.map((project) => (
                <article className="comparison-card" key={documentId(project)}>
                  <div className="comparison-media">
                    <BeforeAfter project={project} />
                  </div>
                  <div className="comparison-caption">
                    <h3>{project.vehicle?.name ?? "Avtomobil"} — {project.title}</h3>
                    <button
                      type="button"
                      onClick={() => setComparisonModalId(documentId(project))}
                      aria-label="Taqqoslashni kattalashtirish"
                    >⛶</button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-state">Oldin va keyin suratlari Strapi’da kiritilgach shu yerda ko‘rinadi.</p>
          )}
        </section>

        <section id="maqola" className="section section-soft">
          <div className="section-heading heading-inline">
            <div>
              <span className="eyebrow">04 · FOYDALI</span>
              <h2>Maqolalar</h2>
              <p>Avtomobil saloni, parvarish va xizmatlar haqida.</p>
            </div>
            <a className="text-link" href="https://t.me/avtochexoluz2" target="_blank" rel="noreferrer">Telegram kanal <span>↗</span></a>
          </div>
          <div className="article-grid">
            {displayArticles.map((article) => (
              <ArticleCard
                article={article}
                demo={(article as DisplayArticle).isDemo === true}
                key={documentId(article)}
              />
            ))}
          </div>
        </section>

        <section id="video" className="section section-soft">
          <div className="section-heading">
            <span className="eyebrow">05 · VIDEO</span>
            <h2>Vlog va videolar</h2>
            <p>Instagram va YouTube’dan so‘nggi postlar. Videolarni bosib ko‘ring.</p>
          </div>
          <div className="video-grid">
            {displayVideos.map((video) => {
              const demoVideo = (video as DisplayVideo).isDemo;
              const demoIndex = (video as DisplayVideo).demoIndex ?? 0;
              const src = demoVideo
                ? DEMO_VIDEO
                : safeVideoUrl(mediaUrl(video.video) ?? video.videoUrl);
              const poster = demoVideo
                ? demoImage(demoIndex)
                : mediaUrl(video.thumbnail) ?? (src ? youtubeThumbnail(src) : undefined);
              const isShort = isShortVideoUrl(src ?? "") ||
                videoOrientations[documentId(video)] === "short";
              return (
                <article className={`video-card${isShort ? " video-card-short" : ""}`} key={documentId(video)}>
                  <button
                    type="button"
                    className="video-preview"
                    onClick={() => setVideoModalId(documentId(video))}
                    disabled={!src}
                    aria-label={`${video.title} videosini ochish`}
                  >
                    {poster ? (
                      <Image src={poster} alt="" width={1200} height={750} unoptimized />
                    ) : (
                      <span className="video-placeholder">AVTOCHEXOL VLOG</span>
                    )}
                    {src && <span className="video-play" aria-hidden="true">▶</span>}
                    <span className="video-caption">{video.title}</span>
                  </button>
                  {src && !demoVideo && !videoEmbedUrl(src) && (
                    <video
                      className="video-meta-reader"
                      preload="metadata"
                      src={src}
                      muted
                      onLoadedMetadata={(event) => {
                        const element = event.currentTarget;
                        if (!element.videoWidth || !element.videoHeight) return;
                        const next = element.videoHeight > element.videoWidth ? "short" : "long";
                        setVideoOrientations((current) =>
                          current[documentId(video)] === next
                            ? current
                            : { ...current, [documentId(video)]: next },
                        );
                      }}
                    />
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <section id="market" className="section market-section">
          <div className="section-heading">
            <span className="eyebrow">06 · DO‘KON</span>
            <h2>Market</h2>
            <p>Tayyor mahsulotlar, xizmatlar va foydali paketlar — buyurtma Telegram orqali.</p>
          </div>
          <div className="market-grid">
            {displayMarketItems.map((item) => (
              <MarketCard
                item={item}
                onAdd={addToCart}
                onOpen={(marketItem) => setMarketModalId(documentId(marketItem))}
                demo={(item as DisplayMarketItem).isDemo === true}
                key={documentId(item)}
              />
            ))}
          </div>
        </section>

        <section className="section payment-section">
          <div className="section-heading">
            <span className="eyebrow">07 · TO‘LOV</span>
            <h2>Qulay to‘lov</h2>
            <p>To‘lov va nasiya tafsilotlarini xizmat tanlashda kelishib olamiz.</p>
          </div>
          <div className="payment-grid">
            <div><span className="payment-symbol">₮</span><h3>Naqd to‘lov</h3><p>Xizmat yoki mahsulot tayyor bo‘lgach.</p></div>
            <div><span className="payment-symbol">↗</span><h3>O‘tkazma</h3><p>To‘lov usulini operator bilan aniqlashtiring.</p></div>
            <div><span className="payment-symbol">◷</span><h3>Nasiya</h3><p>Muddat va boshlang‘ich to‘lov ustaxonada kelishiladi.</p></div>
          </div>
        </section>

        <section id="aloqa" className="contact-section">
          <div className="contact-copy">
            <span className="eyebrow">08 · BIZ BILAN BOG‘LANING</span>
            <h2>Avtomobilingizga<br />yangicha ko‘rinish bering.</h2>
            <p>Kelishdan oldin qo‘ng‘iroq qiling — xizmat va narx bo‘yicha maslahat beramiz.</p>
            <div className="contact-actions">
              <a className="button" href="tel:+998958049669">+998 95 804-96-69</a>
              <a className="button button-light-outline" href="https://t.me/avtochexoluz2" target="_blank" rel="noreferrer">Telegram</a>
            </div>
          </div>
          <div className="contact-card">
            <span className="contact-pin">⌖</span>
            <h3>Surxondaryo, Angor</h3>
            <p>Har kuni ochiq. Ustaxonaga tashrifdan avval bog‘laning.</p>
            <a href="https://maps.google.com/?q=Angor,Surxondaryo" target="_blank" rel="noreferrer">Xaritada ochish ↗</a>
            <div className="contact-socials">
              <a href="https://instagram.com/avtochexol.uz" target="_blank" rel="noreferrer">Instagram ↗</a>
              <a href="https://youtube.com/@avtochexoluz" target="_blank" rel="noreferrer">YouTube ↗</a>
              <a href="https://t.me/avtochexoluz2" target="_blank" rel="noreferrer">Telegram ↗</a>
            </div>
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <a className="logo" href="#top">AVTO<span>CHEXOL</span><small>.UZ</small></a>
        <p>© {currentYear} Avtochexol.uz · Surxondaryo, Angor</p>
        <div className="site-footer-stats" aria-label="Sayt statistikasi">
          <span><strong>{dailyVisitors}</strong> Bugungi tashrif</span>
          <span><strong>{pageViews}</strong> Sahifa ko‘rish</span>
          <span><strong>{hostHits}</strong> Xost hitlari</span>
        </div>
        <a href="tel:+998958049669">+998 95 804-96-69</a>
      </footer>

      {activeStoryDetails && (
        <div
          className="media-backdrop story-viewer-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActiveStory(null);
          }}
        >
          <section className="story-viewer" role="dialog" aria-modal="true" aria-label={activeStoryDetails.label}>
            <div className="story-progress" aria-hidden="true"><span /></div>
            <button
              type="button"
              className="story-viewer-close"
              onClick={() => setActiveStory(null)}
              aria-label="Storyni yopish"
            >
              ×
            </button>
            <Image
              className="story-viewer-image"
              src={activeStoryDetails.image}
              alt={activeStoryDetails.title}
              width={900}
              height={1200}
              unoptimized
            />
            <div className="story-viewer-shade" />
            <div className="story-viewer-copy">
              <span>{activeStoryDetails.label}</span>
              <h2>{activeStoryDetails.title}</h2>
              {activeStoryDetails.text && <p>{activeStoryDetails.text}</p>}
              {activeStoryDetails.external ? (
                <a
                  className="story-viewer-link"
                  href={activeStoryDetails.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  YouTube’da ko‘rish ↗
                </a>
              ) : (
                <Link className="story-viewer-link" href={activeStoryDetails.href} onClick={() => setActiveStory(null)}>
                  To‘liq sahifani ochish ↗
                </Link>
              )}
            </div>
          </section>
        </div>
      )}

      {galleryProject && (
        <div
          className="media-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setGalleryProjectId(null);
          }}
        >
          <section className="gallery-modal" role="dialog" aria-modal="true" aria-label="Bajarilgan ishlar galereyasi">
            <div className="gallery-image">
              <Image
                src={galleryProject.isDemo
                  ? demoImage(galleryProject.demoIndex ?? galleryIndex)
                  : mediaUrl(galleryProject.afterImage) ?? demoImage(galleryIndex)}
                alt={`${galleryProject.vehicle?.name ?? "Avtomobil"} — ${galleryProject.title}`}
                width={1200}
                height={900}
                unoptimized
              />
              <button type="button" className="media-close" onClick={() => setGalleryProjectId(null)} aria-label="Yopish">×</button>
            </div>
            {!galleryProject.isDemo && (galleryProject.gallery ?? []).some((media) => mediaUrl(media)) && (
              <div className="project-extra-gallery" aria-label="Qo‘shimcha rasm va videolar">
                {(galleryProject.gallery ?? []).map((media, mediaIndex) => {
                  const url = mediaUrl(media);
                  if (!url) return null;
                  const isVideo = media?.mime?.startsWith("video/") ||
                    /\.(mp4|webm|mov|m4v|ogv)(?:\?|$)/i.test(url);
                  return isVideo ? (
                    <video key={`${url}-${mediaIndex}`} src={url} controls playsInline />
                  ) : (
                    <Image
                      key={`${url}-${mediaIndex}`}
                      src={url}
                      alt={`${galleryProject.title} — qo‘shimcha rasm ${mediaIndex + 1}`}
                      width={600}
                      height={450}
                      unoptimized
                    />
                  );
                })}
              </div>
            )}
            <div className="gallery-controls">
              <button type="button" onClick={() => moveGallery(-1)} aria-label="Oldingi ish">‹</button>
              <span>{galleryProject.vehicle?.name ?? "Avtomobil"} — {galleryProject.title}</span>
              <small>{galleryIndex + 1} / {filteredProjects.length}</small>
              <button type="button" onClick={() => moveGallery(1)} aria-label="Keyingi ish">›</button>
              <button type="button" className="gallery-close" onClick={() => setGalleryProjectId(null)}>Yopish</button>
            </div>
          </section>
        </div>
      )}

      {comparisonModalProject && (
        <div
          className="media-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setComparisonModalId(null);
          }}
        >
          <section className="comparison-modal" role="dialog" aria-modal="true" aria-label="Oldin va keyin taqqoslash">
            <div className="comparison-modal-image">
              <BeforeAfter project={comparisonModalProject} />
            </div>
            <h2>{comparisonModalProject.vehicle?.name ?? "Avtomobil"} — {comparisonModalProject.title}</h2>
            <button type="button" className="gallery-close" onClick={() => setComparisonModalId(null)}>Yopish</button>
          </section>
        </div>
      )}

      {videoModal && videoModalSrc && (
        <div
          className="media-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setVideoModalId(null);
          }}
        >
          <section
            className={`video-modal${videoModalShort ? " video-modal-short" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={videoModal.title}
          >
            <button type="button" className="media-close" onClick={() => setVideoModalId(null)} aria-label="Yopish">×</button>
            <div className="video-modal-frame">
              {videoModalEmbed ? (
                <iframe
                  src={videoModalEmbed}
                  title={videoModal.title}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  autoPlay
                  controls
                  playsInline
                  preload="metadata"
                  poster={videoModalDemo ? demoImage((videoModal as DisplayVideo).demoIndex ?? 0) : mediaUrl(videoModal.thumbnail)}
                  src={videoModalSrc}
                  onLoadedMetadata={(event) => {
                    const element = event.currentTarget;
                    if (!element.videoWidth || !element.videoHeight) return;
                    setVideoOrientations((current) => ({
                      ...current,
                      [documentId(videoModal)]: element.videoHeight > element.videoWidth ? "short" : "long",
                    }));
                  }}
                >
                  Video ijro etilmadi.
                </video>
              )}
            </div>
            <h2>{videoModal.title}</h2>
            {videoModal.description && <p>{videoModal.description}</p>}
          </section>
        </div>
      )}

      {marketModal && (
        <div
          className="media-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setMarketModalId(null);
          }}
        >
          <section className="market-modal" role="dialog" aria-modal="true" aria-label={`${marketModal.title} tafsilotlari`}>
            <button type="button" className="media-close" onClick={() => setMarketModalId(null)} aria-label="Yopish">×</button>
            <div className="market-modal-gallery">
              {marketModalImages.length ? marketModalImages.map((url, index) => (
                <div className="market-modal-image" key={`${url}-${index}`}>
                  <Image src={url} alt={`${marketModal.title} — rasm ${index + 1}`} width={1200} height={900} unoptimized />
                </div>
              )) : (
                <div className="market-modal-placeholder">AVTOCHEXOL</div>
              )}
            </div>
            <div className="market-modal-copy">
              <span className="eyebrow">
                {marketModal.kind === "package" ? "PAKET" : marketModal.kind === "service" ? "XIZMAT" : "MAHSULOT"}
              </span>
              <h2>{marketModal.title}</h2>
              {marketModal.description && <p>{marketModal.description}</p>}
              <div className="market-modal-buy">
                <strong>{formatPrice(marketModal.price)}</strong>
                {(marketModal as DisplayMarketItem).isDemo ? (
                  <a className="button" href="tel:+998958049669">Bog‘lanish</a>
                ) : (
                  <button
                    type="button"
                    className="button"
                    disabled={marketModal.isAvailable === false}
                    onClick={() => {
                      addToCart(marketModal);
                      setMarketModalId(null);
                    }}
                  >
                    {marketModal.isAvailable === false ? "Mavjud emas" : "Savatga qo‘shish"}
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {cart.length > 0 && (
        <button
          className="cart-fab"
          type="button"
          onClick={() => setCartOpen(true)}
          aria-label={`Savat, ${cart.reduce((sum, line) => sum + line.quantity, 0)} ta mahsulot`}
        >
          Savat <span>{cart.reduce((sum, line) => sum + line.quantity, 0)}</span>
        </button>
      )}

      <div className={`social-bird${socialsOpen ? " social-bird-open" : ""}`}>
        {socialsOpen && (
          <div className="social-bird-links" role="group" aria-label="Ijtimoiy tarmoqlar">
            <a href="https://instagram.com/avtochexol.uz" target="_blank" rel="noreferrer" aria-label="Instagram">
              <SocialIcon platform="instagram" />
              <span>Instagram</span>
            </a>
            <a href="https://t.me/avtochexoluz2" target="_blank" rel="noreferrer" aria-label="Telegram">
              <SocialIcon platform="telegram" />
              <span>Telegram</span>
            </a>
            <a href="https://youtube.com/@avtochexoluz" target="_blank" rel="noreferrer" aria-label="YouTube">
              <SocialIcon platform="youtube" />
              <span>YouTube</span>
            </a>
          </div>
        )}
        <button
          type="button"
          className="social-bird-toggle"
          aria-label={socialsOpen ? "Ijtimoiy tarmoqlarni yopish" : "Ijtimoiy tarmoqlarni ochish"}
          aria-expanded={socialsOpen}
          aria-haspopup="true"
          onClick={() => setSocialsOpen((open) => !open)}
        >
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" strokeWidth="4" />
            <circle cx="24" cy="24" r="5" fill="currentColor" />
            <path d="M6.5 20.5 19 23m22.5-2.5L29 23m-5 6v13m-13-25a13 13 0 0 1 26 0" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3.5" />
          </svg>
        </button>
      </div>

      {cartOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setCartOpen(false);
        }}>
          <section className="order-modal" role="dialog" aria-modal="true" aria-labelledby="order-title">
            <button type="button" className="modal-close" onClick={() => setCartOpen(false)} aria-label="Yopish">×</button>
            <span className="eyebrow">AVTOCHEXOL MARKET</span>
            <h2 id="order-title">Buyurtma savati</h2>
            {cart.length === 0 ? (
              <p className="empty-state">Savat hozircha bo‘sh.</p>
            ) : (
              <div className="cart-lines">
                {cart.map((line) => (
                  <div className="cart-line" key={documentId(line.item)}>
                    <div><strong>{line.item.title}</strong><small>{formatPrice(line.item.price)}</small></div>
                    <div className="quantity-control">
                      <button type="button" onClick={() => changeQuantity(line.item, -1)} aria-label="Kamaytirish">−</button>
                      <span>{line.quantity}</span>
                      <button type="button" onClick={() => changeQuantity(line.item, 1)} aria-label="Ko‘paytirish">+</button>
                    </div>
                  </div>
                ))}
                <div className="cart-total"><span>Taxminiy jami</span><strong>{formatPrice(cartTotal)}</strong></div>
              </div>
            )}
            {cart.length > 0 && (
              <form className="order-form" onSubmit={submitOrder}>
                <label>Ismingiz<input required minLength={2} maxLength={100} value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="Ism familiya" /></label>
                <label>Telefon raqamingiz<input required type="tel" minLength={7} maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+998 90 123-45-67" /></label>
                <label>Izoh <span>(ixtiyoriy)</span><textarea maxLength={1000} value={orderNote} onChange={(event) => setOrderNote(event.target.value)} placeholder="Qo‘shimcha ma’lumot" rows={3} /></label>
                <button className="button order-submit" type="submit" disabled={isSending}>
                  {isSending ? "Yuborilmoqda..." : "Buyurtma berish"}
                </button>
              </form>
            )}
            {orderState && <p className={orderState.startsWith("Buyurtmangiz") ? "order-success" : "order-error"} role="status">{orderState}</p>}
          </section>
        </div>
      )}
    </>
  );
}
