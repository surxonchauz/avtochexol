import { NextRequest, NextResponse } from "next/server";
import { getProjectsPage } from "@/lib/strapi";

export async function GET(request: NextRequest) {
  const rawPage = Number(request.nextUrl.searchParams.get("page") ?? "1");
  if (!Number.isInteger(rawPage) || rawPage < 1) {
    return NextResponse.json({ error: "Sahifa raqami noto‘g‘ri." }, { status: 400 });
  }

  try {
    const projects = await getProjectsPage(rawPage);
    return NextResponse.json({ projects });
  } catch (error) {
    console.error("Bajarilgan ishlarni yuklab bo‘lmadi:", error);
    return NextResponse.json(
      { error: "Bajarilgan ishlarni yuklab bo‘lmadi. Iltimos, qayta urinib ko‘ring." },
      { status: 502 },
    );
  }
}
