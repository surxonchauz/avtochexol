import { NextResponse } from "next/server";

const STRAPI_URL =
  process.env.STRAPI_API_URL ??
  process.env.NEXT_PUBLIC_STRAPI_URL ??
  "http://localhost:1337";

type RouteContext = { params: Promise<{ documentId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { documentId } = await context.params;
  return proxyCommentRequest(
    `/api/articles/${encodeURIComponent(documentId)}/comments`,
  );
}

export async function POST(request: Request, context: RouteContext) {
  const { documentId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Izoh ma’lumotlari noto‘g‘ri." }, { status: 400 });
  }
  return proxyCommentRequest(
    `/api/articles/${encodeURIComponent(documentId)}/comments`,
    body,
  );
}

async function proxyCommentRequest(path: string, body?: unknown) {
  try {
    const response = await fetch(`${STRAPI_URL}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const payload: unknown = await response.json().catch(() => null);
    return NextResponse.json(payload, { status: response.status });
  } catch (error) {
    console.error("Strapi izoh endpointiga ulanib bo‘lmadi:", error);
    return NextResponse.json({ error: "Izohlar hozir yuklanmadi." }, { status: 502 });
  }
}
