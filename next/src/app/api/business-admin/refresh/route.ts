import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  cookieMaxAge,
  cookieValueFromSetCookie,
  fetchBusinessAdminProfile,
  REFRESH_COOKIE,
  refreshedTokenFrom,
  refreshStrapiAccessToken,
  revokeStrapiAdminSession,
  safeReturnPath,
  secureCookie,
  STRAPI_REFRESH_COOKIE,
} from "@/lib/business-admin-auth";

export async function GET(request: Request) {
  const jar = await cookies();
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    return NextResponse.redirect(new URL("/business-admin/login", request.url));
  }

  try {
    const refreshed = await refreshStrapiAccessToken(refreshToken);
    const payload: unknown = await refreshed.json().catch(() => null);
    const accessToken = refreshedTokenFrom(payload);
    const rotatedRefreshToken = cookieValueFromSetCookie(
      refreshed.headers,
      STRAPI_REFRESH_COOKIE,
    );
    if (!refreshed.ok || !accessToken || !rotatedRefreshToken) {
      return NextResponse.redirect(new URL("/business-admin/login", request.url));
    }

    const profile = await fetchBusinessAdminProfile(accessToken);
    if (!profile.ok) {
      if (profile.status === 403) {
        await revokeStrapiAdminSession(accessToken, rotatedRefreshToken);
      }
      return NextResponse.redirect(
        new URL(profile.status === 403 ? "/business-admin/login?access=denied" : "/business-admin/login", request.url),
      );
    }

    const response = NextResponse.redirect(
      new URL(safeReturnPath(new URL(request.url).searchParams.get("next")), request.url),
    );
    response.cookies.set(ACCESS_COOKIE, accessToken, {
      httpOnly: true,
      secure: secureCookie(),
      sameSite: "strict",
      path: "/",
      maxAge: cookieMaxAge(accessToken),
    });
    response.cookies.set(REFRESH_COOKIE, rotatedRefreshToken, {
      httpOnly: true,
      secure: secureCookie(),
      sameSite: "strict",
      path: "/",
    });
    return response;
  } catch (error) {
    console.error("Strapi admin sessiyasini yangilab bo‘lmadi:", error);
    return NextResponse.redirect(new URL("/business-admin/login", request.url));
  }
}
