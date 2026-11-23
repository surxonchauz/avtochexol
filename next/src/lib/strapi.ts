const API_URL =
  process.env.STRAPI_API_URL ??
  process.env.NEXT_PUBLIC_STRAPI_URL ??
  "http://localhost:1337";
const PUBLIC_MEDIA_URL =
  process.env.NEXT_PUBLIC_MEDIA_URL ??
  process.env.NEXT_PUBLIC_STRAPI_URL ??
  process.env.STRAPI_PUBLIC_URL ??
  API_URL;

type Attributes = Record<string, unknown> & {
  id?: number;
  documentId?: string;
};

export type MediaEntry = {
  url?: string;
  mime?: string;
  alternativeText?: string;
  formats?: Record<string, { url?: string }>;
};
export type Media = MediaEntry | null;

export type Service = {
  id?: number;
  documentId?: string;
  name: string;
  slug?: string;
  description?: string;
  sortOrder?: number;
};

export type Price = {
  amount?: number | string | null;
  priceType?: "fixed" | "from" | "quote" | "not-set";
  note?: string;
  service?: Service | null;
};

export type VehicleType = { name?: string; slug?: string };

export type TeamMember = {
  id?: number;
  documentId?: string;
  name: string;
  position: string;
  photo?: Media;
  bio?: string;
  experience?: string;
  phone?: string;
  instagramUrl?: string;
  telegramUrl?: string;
  sortOrder?: number;
};

export type Vehicle = {
  id?: number;
  documentId?: string;
  name: string;
  slug?: string;
  image?: Media;
  vehicleType?: VehicleType | null;
  prices?: Price[];
};

export type Project = {
  id?: number;
  documentId?: string;
  title: string;
  publishedAt?: string;
  description?: string;
  beforeImage?: Media;
  afterImage?: Media;
  gallery?: Media[];
  vehicle?: Vehicle | null;
  services?: Service[];
};

export type Article = {
  id?: number;
  documentId?: string;
  title: string;
  slug?: string;
  excerpt?: string;
  body?: string;
  cover?: Media;
  publishedAt?: string;
};

export type Video = {
  id?: number;
  documentId?: string;
  title: string;
  description?: string;
  video?: Media;
  videoUrl?: string;
  thumbnail?: Media;
};

export type MarketItem = {
  id?: number;
  documentId?: string;
  title: string;
  kind: "product" | "service" | "package";
  description?: string;
  price: number | string;
  cover?: Media;
  images?: Media[];
  isAvailable?: boolean;
};

export type SocialPost = {
  id?: number;
  documentId?: string;
  platform: "instagram" | "telegram";
  externalUrl?: string;
  caption?: string;
  mediaType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  contentKind?: string;
};

export type SiteData = {
  vehicles: Vehicle[];
  projects: Project[];
  articles: Article[];
  videos: Video[];
  marketItems: MarketItem[];
  socialPosts: SocialPost[];
  unavailable: string[];
};

export async function getChexolProjects(
  page: number,
  vehicleSlug?: string,
): Promise<Project[]> {
  const query = new URLSearchParams({
    "filters[services][slug][$eq]": "chexol-qayta-tikish",
    "populate[vehicle][populate][vehicleType]": "true",
    "populate[beforeImage]": "true",
    "populate[afterImage]": "true",
    "populate[gallery]": "true",
    "sort[0]": "publishedAt:desc",
    "pagination[page]": String(page),
    "pagination[pageSize]": "20",
  });
  if (vehicleSlug) {
    query.set("filters[vehicle][slug][$eq]", vehicleSlug);
  }
  const projects = await getCollection<Project>(`projects?${query.toString()}`);
  return projects.map((project) => ({
    ...project,
    gallery: entries<MediaEntry>(project.gallery),
  }));
}

export async function getProjectsPage(page: number): Promise<Project[]> {
  const query = new URLSearchParams({
    "populate[vehicle][populate][vehicleType]": "true",
    "populate[beforeImage]": "true",
    "populate[afterImage]": "true",
    "populate[gallery]": "true",
    "sort[0]": "publishedAt:desc",
    "pagination[page]": String(page),
    "pagination[pageSize]": "20",
  });
  const projects = await getCollection<Project>(`projects?${query.toString()}`);
  return projects.map((project) => ({
    ...project,
    vehicle: entry<Vehicle>(project.vehicle),
    gallery: entries<MediaEntry>(project.gallery),
  }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function attributes<T extends Attributes>(value: unknown): T {
  if (!isRecord(value)) return {} as T;
  if ("data" in value) return attributes<T>(value.data);
  if (isRecord(value.attributes)) {
    return {
      ...value.attributes,
      id: typeof value.id === "number" ? value.id : undefined,
      documentId:
        typeof value.documentId === "string" ? value.documentId : undefined,
    } as T;
  }
  return value as T;
}

export function entries<T extends Attributes>(value: unknown): T[] {
  if (isRecord(value) && "data" in value) return entries<T>(value.data);
  if (!Array.isArray(value)) return [];
  return value.map((entry) => attributes<T>(entry));
}

export function entry<T extends Attributes>(value: unknown): T | null {
  if (!value) return null;
  return attributes<T>(value);
}

export function mediaUrl(media: Media | undefined, baseUrl = PUBLIC_MEDIA_URL) {
  const resolved = entry<NonNullable<Media>>(media);
  if (!resolved?.url) return undefined;
  return resolved.url.startsWith("http") ? resolved.url : `${baseUrl}${resolved.url}`;
}

export function formatPrice(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return "Kelishiladi";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Kelishiladi";
  return `${new Intl.NumberFormat("ru-RU").format(amount)} so'm`;
}

export async function getCollection<T extends Attributes>(
  path: string,
): Promise<T[]> {
  const response = await fetch(`${API_URL}/api/${path}`, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(
      `Strapi ${path.split("?")[0]} so‘rovi ${response.status} ${response.statusText} xato qaytardi.`,
    );
  }
  const payload: unknown = await response.json();
  return entries<T>(isRecord(payload) ? payload.data : undefined);
}

export async function loadSiteData(): Promise<SiteData> {
  const paths = [
    "vehicles?populate[image]=true&populate[vehicleType]=true&populate[prices][populate][service]=true&sort[0]=sortOrder:asc&pagination[pageSize]=100",
    "projects?populate=*&sort[0]=publishedAt:desc&pagination[pageSize]=20",
    "articles?populate=*&sort[0]=publishedAt:desc&pagination[pageSize]=6",
    "videos?populate=*&sort[0]=publishedAt:desc&pagination[pageSize]=6",
    "market-items?populate=*&sort[0]=sortOrder:asc&pagination[pageSize]=12",
    "social-posts?sort[0]=externalPublishedAt:desc&pagination[pageSize]=8",
  ];
  let results = await Promise.allSettled(paths.map((path) => getCollection(path)));
  if (results.some((result) => result.status === "rejected")) {
    await new Promise((resolve) => setTimeout(resolve, 750));
    results = await Promise.allSettled(
      results.map((result, index) =>
        result.status === "rejected"
          ? getCollection(paths[index])
          : Promise.resolve(result.value),
      ),
    );
  }

  const data = results.map((result) =>
    result.status === "fulfilled" ? result.value : [],
  );
  const failures = results.flatMap((result, index) =>
    result.status === "rejected"
      ? [
          {
            section: paths[index].split("?")[0],
            reason:
              result.reason instanceof Error
                ? result.reason.message
                : String(result.reason),
          },
        ]
      : [],
  );
  const unavailable = failures.map(({ section }) => section);

  if (failures.length) {
    console.warn("Strapi bo‘limlarini yuklab bo‘lmadi:", failures);
  }

  const vehicles = entries<Vehicle>(data[0]).map((vehicle) => ({
    ...vehicle,
    vehicleType: entry<VehicleType>(vehicle.vehicleType),
    prices: entries<Price>(vehicle.prices).map((price) => ({
      ...price,
      service: entry<Service>(price.service),
    })),
  }));
  const projects = entries<Project>(data[1]).map((project) => ({
    ...project,
    vehicle: entry<Vehicle>(project.vehicle),
    gallery: entries<MediaEntry>(project.gallery),
  }));

  return {
    vehicles,
    projects,
    articles: entries<Article>(data[2]),
    videos: entries<Video>(data[3]),
    marketItems: entries<MarketItem>(data[4]),
    socialPosts: entries<SocialPost>(data[5]),
    unavailable,
  };
}
