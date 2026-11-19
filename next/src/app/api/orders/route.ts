import { NextResponse } from "next/server";

const STRAPI_URL =
  process.env.STRAPI_API_URL ??
  process.env.NEXT_PUBLIC_STRAPI_URL ??
  "http://localhost:1337";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Buyurtma ma’lumotlari noto‘g‘ri." }, { status: 400 });
  }

  try {
    const response = await fetch(`${STRAPI_URL}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const payload: unknown = await response.json().catch(() => null);
    return NextResponse.json(payload, { status: response.status });
  } catch (error) {
    console.error("Strapi buyurtma endpointiga ulanib bo‘lmadi:", error);
    return NextResponse.json(
      { error: "Buyurtma yuborilmadi. Iltimos, telefon orqali bog‘laning." },
      { status: 502 },
    );
  }
}
