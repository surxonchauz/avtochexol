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
  secureCookie,
  STRAPI_REFRESH_COOKIE,
} from "@/lib/business-admin-auth";

function setSessionCookies(
  response: NextResponse,
  accessToken: string,
  refreshToken?: string,
) {
  response.cookies.set(ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    secure: secureCookie(),
    sameSite: "strict",
    path: "/",
    maxAge: cookieMaxAge(accessToken),
  });
  if (refreshToken) {
    response.cookies.set(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: secureCookie(),
      sameSite: "strict",
      path: "/",
    });
  }
}

export async function GET() {
  const jar = await cookies();
  const currentAccessToken = jar.get(ACCESS_COOKIE)?.value;
  const currentRefreshToken = jar.get(REFRESH_COOKIE)?.value;
  let accessToken = currentAccessToken;
  let rotatedRefreshToken: string | undefined;
  let refreshUnavailable = false;

  let profileResponse: Response | undefined;
  try {
    profileResponse = accessToken
      ? await fetchBusinessAdminProfile(accessToken)
      : undefined;
  } catch (error) {
    console.error("Biznes boshqaruvi sessiyasini tekshirib bo‘lmadi:", error);
    return NextResponse.json(
      { error: "Kirish xizmati hozircha ishlamayapti." },
      { status: 503 },
    );
  }

  if ((!profileResponse || profileResponse.status === 401) && currentRefreshToken) {
    try {
      const refreshed = await refreshStrapiAccessToken(currentRefreshToken);
      const payload: unknown = await refreshed.json().catch(() => null);
      const token = refreshedTokenFrom(payload);
      rotatedRefreshToken = cookieValueFromSetCookie(
        refreshed.headers,
        STRAPI_REFRESH_COOKIE,
      );
      if (refreshed.ok && token && rotatedRefreshToken) {
        accessToken = token;
        profileResponse = await fetchBusinessAdminProfile(token);
      } else if (refreshed.status >= 500) {
        refreshUnavailable = true;
      }
    } catch (error) {
      console.error("Strapi admin sessiyasini yangilab bo‘lmadi:", error);
      refreshUnavailable = true;
    }
  }

  if (refreshUnavailable) {
    return NextResponse.json(
      { error: "Kirish xizmati hozircha ishlamayapti." },
      { status: 503 },
    );
  }

  if (!profileResponse?.ok || !accessToken) {
    if (profileResponse?.status === 403 && currentRefreshToken) {
      try {
        await revokeStrapiAdminSession(
          accessToken ?? "",
          rotatedRefreshToken ?? currentRefreshToken,
        );
      } catch (error) {
        console.error("Ruxsati bekor qilingan Strapi sessiyasini yopib bo‘lmadi:", error);
      }
    }
    const response = NextResponse.json(
      { error: "Biznes boshqaruviga kirish tasdiqlanmadi." },
      {
        status: profileResponse?.status === 403
          ? 403
          : profileResponse?.status === 401 || !profileResponse
            ? 401
            : 503,
      },
    );
    if (
      profileResponse?.status === 401 ||
      profileResponse?.status === 403 ||
      (!profileResponse && !currentRefreshToken)
    ) {
      response.cookies.delete(ACCESS_COOKIE);
      response.cookies.delete(REFRESH_COOKIE);
    }
    return response;
  }

  const profile: unknown = await profileResponse.json().catch(() => null);
  const response = NextResponse.json(profile);
  setSessionCookies(response, accessToken, rotatedRefreshToken);
  return response;
}
