import { NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  accessTokenFrom,
  cookieMaxAge,
  cookieValueFromSetCookie,
  fetchBusinessAdminProfile,
  REFRESH_COOKIE,
  revokeStrapiAdminSession,
  secureCookie,
  strapiUrl,
  STRAPI_REFRESH_COOKIE,
} from "@/lib/business-admin-auth";

type LoginBody = { email?: unknown; password?: unknown };

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "So‘rov manbasi ruxsat etilmagan." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Kirish ma’lumotlari noto‘g‘ri." }, { status: 400 });
  }
  const credentials = typeof body === "object" && body !== null
    ? body as LoginBody
    : null;
  if (
    !credentials ||
    typeof credentials.email !== "string" ||
    credentials.email.length > 254 ||
    typeof credentials.password !== "string" ||
    credentials.password.length < 1 ||
    credentials.password.length > 1024
  ) {
    return NextResponse.json({ error: "Email yoki parol noto‘g‘ri." }, { status: 400 });
  }

  let upstream: Response;
  try {
    upstream = await fetch(strapiUrl("/admin/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        email: credentials.email.trim(),
        password: credentials.password,
      }),
      cache: "no-store",
    });
  } catch (error) {
    console.error("Strapi admin login xizmatiga ulanib bo‘lmadi:", error);
    return NextResponse.json(
      { error: "Kirish xizmati hozircha ishlamayapti." },
      { status: 503 },
    );
  }

  const payload: unknown = await upstream.json().catch(() => null);
  const accessToken = accessTokenFrom(payload);
  const refreshToken = cookieValueFromSetCookie(
    upstream.headers,
    STRAPI_REFRESH_COOKIE,
  );
  if (!upstream.ok || !accessToken || !refreshToken) {
    return NextResponse.json(
      { error: "Email yoki parol noto‘g‘ri, yoki ERP’ga kirish huquqi yo‘q." },
      { status: upstream.status === 429 ? 429 : 401 },
    );
  }

  let profile: Response;
  try {
    profile = await fetchBusinessAdminProfile(accessToken);
  } catch (error) {
    console.error("ERP admin huquqini tekshirib bo‘lmadi:", error);
    profile = new Response(null, { status: 503 });
  }
  if (!profile.ok) {
    try {
      await revokeStrapiAdminSession(accessToken, refreshToken);
    } catch (error) {
      console.error("ERP ruxsatisiz yaratilgan Strapi sessiyasini yopib bo‘lmadi:", error);
    }
    return NextResponse.json(
      {
        error: profile.status === 403
          ? "Bu admin hisobiga biznes boshqaruviga kirish huquqi berilmagan."
          : "Kirish xizmati hozircha ishlamayapti.",
      },
      { status: profile.status === 403 ? 403 : 503 },
    );
  }

  const response = NextResponse.json({ ok: true });
  const secure = secureCookie();
  response.cookies.set(ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    secure,
    sameSite: "strict",
    path: "/",
    maxAge: cookieMaxAge(accessToken),
  });
  response.cookies.set(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    secure,
    sameSite: "strict",
    path: "/",
  });
  return response;
}
