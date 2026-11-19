import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  cookieValueFromSetCookie,
  REFRESH_COOKIE,
  refreshedTokenFrom,
  refreshStrapiAccessToken,
  revokeStrapiAdminSession,
  secureCookie,
  STRAPI_REFRESH_COOKIE,
} from "@/lib/business-admin-auth";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== request.headers.get("host")) {
        return NextResponse.json({ error: "So‘rov manbasi ruxsat etilmagan." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "So‘rov manbasi noto‘g‘ri." }, { status: 403 });
    }
  }

  const jar = await cookies();
  let accessToken = jar.get(ACCESS_COOKIE)?.value;
  let refreshToken = jar.get(REFRESH_COOKIE)?.value;
  let logoutFailed = false;
  if (refreshToken) {
    try {
      const refreshed = await refreshStrapiAccessToken(refreshToken);
      const payload: unknown = await refreshed.json().catch(() => null);
      const newAccessToken = refreshedTokenFrom(payload);
      const rotatedRefreshToken = cookieValueFromSetCookie(
        refreshed.headers,
        STRAPI_REFRESH_COOKIE,
      );
      if (refreshed.ok && newAccessToken && rotatedRefreshToken) {
        accessToken = newAccessToken;
        refreshToken = rotatedRefreshToken;
        const logoutResponse = await revokeStrapiAdminSession(accessToken, refreshToken);
        logoutFailed = !logoutResponse.ok && logoutResponse.status !== 401;
      } else if (refreshed.status === 401 && accessToken) {
        const logoutResponse = await revokeStrapiAdminSession(accessToken);
        logoutFailed = !logoutResponse.ok && logoutResponse.status !== 401;
      } else {
        logoutFailed = true;
      }
    } catch (error) {
      console.error("Strapi admin sessiyasini yakunlab bo‘lmadi:", error);
      logoutFailed = true;
    }
  } else if (accessToken) {
    try {
      const response = await revokeStrapiAdminSession(accessToken);
      logoutFailed = !response.ok && response.status !== 401;
    } catch (error) {
      console.error("Strapi admin sessiyasini yakunlab bo‘lmadi:", error);
      logoutFailed = true;
    }
  }

  const response = logoutFailed
    ? NextResponse.json(
        { error: "Sessiyani Strapi’da bekor qilib bo‘lmadi. Tarmoqni tekshirib qayta urinib ko‘ring." },
        { status: 502 },
      )
    : NextResponse.redirect(
        new URL("/business-admin/login?loggedOut=1", request.url),
        { status: 303 },
      );
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure: secureCookie(),
      sameSite: "strict",
      path: "/",
      maxAge: 0,
    });
  }
  return response;
}
