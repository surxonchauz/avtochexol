const STRAPI_URL =
  process.env.STRAPI_API_URL ??
  process.env.NEXT_PUBLIC_STRAPI_URL ??
  "http://localhost:1337";

export const ACCESS_COOKIE = "business_admin_access";
export const REFRESH_COOKIE = "business_admin_refresh";
export const STRAPI_REFRESH_COOKIE = "strapi_admin_refresh";

export type BusinessAdminProfile = {
  id: number;
  email: string;
  firstname: string;
  lastname: string;
  role: "admin" | "operator";
};

export function isBusinessAdminProfile(value: unknown): value is BusinessAdminProfile {
  if (typeof value !== "object" || value === null) return false;
  return (
    "id" in value &&
    typeof value.id === "number" &&
    "email" in value &&
    typeof value.email === "string" &&
    "firstname" in value &&
    typeof value.firstname === "string" &&
    "lastname" in value &&
    typeof value.lastname === "string" &&
    "role" in value &&
    (value.role === "admin" || value.role === "operator")
  );
}

export function strapiUrl(path: string) {
  return `${STRAPI_URL}${path}`;
}

export function secureCookie() {
  return process.env.NODE_ENV === "production";
}

export function cookieValueFromSetCookie(
  headers: Headers,
  name: string,
): string | undefined {
  for (const header of headers.getSetCookie()) {
    const [pair] = header.split(";", 1);
    const separator = pair.indexOf("=");
    if (separator > 0 && pair.slice(0, separator) === name) {
      return pair.slice(separator + 1);
    }
  }
  return undefined;
}

export function accessTokenFrom(payload: unknown): string | undefined {
  if (typeof payload !== "object" || payload === null || !("data" in payload)) {
    return undefined;
  }
  const data = payload.data;
  if (typeof data !== "object" || data === null || !("accessToken" in data)) {
    return undefined;
  }
  return typeof data.accessToken === "string" ? data.accessToken : undefined;
}

export function refreshedTokenFrom(payload: unknown): string | undefined {
  if (typeof payload !== "object" || payload === null || !("data" in payload)) {
    return undefined;
  }
  const data = payload.data;
  if (typeof data !== "object" || data === null || !("token" in data)) {
    return undefined;
  }
  return typeof data.token === "string" ? data.token : undefined;
}

export function safeReturnPath(value: string | null) {
  return value?.startsWith("/business-admin") && !value.startsWith("//")
    ? value
    : "/business-admin";
}

export async function fetchBusinessAdminProfile(accessToken: string) {
  return fetch(strapiUrl("/api/business-admin/session"), {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    cache: "no-store",
  });
}

export async function refreshStrapiAccessToken(refreshToken: string) {
  return fetch(strapiUrl("/admin/access-token"), {
    method: "POST",
    headers: {
      Cookie: `${STRAPI_REFRESH_COOKIE}=${refreshToken}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });
}

export async function revokeStrapiAdminSession(
  accessToken: string,
  refreshToken?: string,
) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  };
  if (refreshToken) {
    headers.Cookie = `${STRAPI_REFRESH_COOKIE}=${refreshToken}`;
  }
  return fetch(strapiUrl("/admin/logout"), {
    method: "POST",
    headers,
    cache: "no-store",
  });
}

export function cookieMaxAge(token: string) {
  const payload = token.split(".")[1];
  if (!payload) return 300;
  try {
    const value: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof value !== "object" ||
      value === null ||
      !("exp" in value) ||
      !("iat" in value)
    ) return 300;
    const expiresAt = Number(value.exp);
    const issuedAt = Number(value.iat);
    const lifetime = expiresAt - issuedAt;
    return Number.isSafeInteger(expiresAt) &&
      Number.isSafeInteger(issuedAt) &&
      lifetime > 0
      ? Math.min(lifetime, 60 * 60)
      : 1;
  } catch {
    return 300;
  }
}
