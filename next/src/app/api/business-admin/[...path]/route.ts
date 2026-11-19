import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, strapiUrl } from "@/lib/business-admin-auth";

type RouteContext = { params: Promise<{ path: string[] }> };

function isAllowedRequest(path: string[], method: string) {
  return (
    path.length === 1 &&
    (
      (path[0] === "services" && method === "GET") ||
      (path[0] === "customers" && ["GET", "POST"].includes(method)) ||
      (path[0] === "orders" && ["GET", "POST"].includes(method)) ||
      (path[0] === "material-categories" && ["GET", "POST"].includes(method)) ||
      (path[0] === "materials" && ["GET", "POST"].includes(method)) ||
      (path[0] === "suppliers" && ["GET", "POST"].includes(method)) ||
      (path[0] === "purchases" && ["GET", "POST"].includes(method))
    )
  ) || (
    path.length === 1 &&
    path[0] === "finance" &&
    ["reports", "periods"].includes(path[1]) &&
    method === "GET"
  ) || (
    path.length === 2 &&
    path[0] === "finance" &&
    ["accounts", "expense-categories", "expenses", "payments", "transfers"].includes(path[1]) &&
    method === "POST"
  ) || (
    path.length === 3 &&
    path[0] === "finance" &&
    path[1] === "periods" &&
    path[2] === "close" &&
    method === "POST"
  ) || (
    path.length === 4 &&
    path[0] === "finance" &&
    path[1] === "periods" &&
    /^\d+$/.test(path[2]) &&
    path[3] === "reopen" &&
    method === "POST"
  ) || (
    path.length === 2 &&
    ((path[0] === "orders" || path[0] === "customers") && method === "PATCH") &&
    /^\d+$/.test(path[1])
  ) || (
    path.length === 2 &&
    (path[0] === "materials" || path[0] === "material-categories") &&
    method === "DELETE" &&
    /^\d+$/.test(path[1])
  ) || (
    path.length === 2 &&
    path[0] === "inventory" &&
    path[1] === "adjustments" &&
    method === "POST"
  ) || (
    path.length === 3 &&
    path[0] === "orders" &&
    /^\d+$/.test(path[1]) &&
    path[2] === "materials" &&
    ["GET", "POST"].includes(method)
  );
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

async function proxy(request: Request, context: RouteContext) {
  const { path } = await context.params;
  const method = request.method.toUpperCase();
  if (!["GET", "POST", "PATCH", "DELETE"].includes(method)) {
    return NextResponse.json({ error: "Bu amal qo‘llab-quvvatlanmaydi." }, { status: 405 });
  }
  if (!isAllowedRequest(path, method)) {
    return NextResponse.json({ error: "So‘ralgan manzil topilmadi." }, { status: 404 });
  }
  if (method !== "GET" && !sameOrigin(request)) {
    return NextResponse.json({ error: "So‘rov manbasi ruxsat etilmagan." }, { status: 403 });
  }

  const accessToken = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!accessToken) {
    return NextResponse.json({ error: "Tizimga qayta kiring." }, { status: 401 });
  }

  let body: string | undefined;
  if (method !== "GET") {
    body = await request.text();
    if (new TextEncoder().encode(body).byteLength > 1_000_000) {
      return NextResponse.json({ error: "So‘rov hajmi juda katta." }, { status: 413 });
    }
  }

  const url = new URL(strapiUrl(`/api/business-admin/${path.join("/")}`));
  url.search = new URL(request.url).search;
  const headers = new Headers({
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  const idempotencyKey = request.headers.get("idempotency-key");
  if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);

  try {
    const upstream = await fetch(url, {
      method,
      headers,
      body,
      cache: "no-store",
    });
    const responseBody = await upstream.text();
    return new NextResponse(responseBody || null, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("ERP API xizmatiga ulanib bo‘lmadi:", error);
    return NextResponse.json(
      { error: "ERP xizmati hozircha ishlamayapti." },
      { status: 503 },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
