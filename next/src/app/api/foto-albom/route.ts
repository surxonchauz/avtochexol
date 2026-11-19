import { NextRequest, NextResponse } from "next/server";
import { getChexolProjects } from "@/lib/strapi";

export async function GET(request: NextRequest) {
  const rawPage = Number(request.nextUrl.searchParams.get("page") ?? "1");
  if (!Number.isInteger(rawPage) || rawPage < 1) {
    return NextResponse.json({ error: "Sahifa raqami noto‘g‘ri." }, { status: 400 });
  }
  const vehicleSlug = request.nextUrl.searchParams.get("vehicleSlug") || undefined;

  try {
    const projects = await getChexolProjects(rawPage, vehicleSlug);
    return NextResponse.json({ projects });
  } catch (error) {
    console.error("Fotoalbom rasmlarini Strapi’dan yuklab bo‘lmadi:", error);
    return NextResponse.json(
      { error: "Fotoalbom rasmlarini yuklab bo‘lmadi. Iltimos, qayta urinib ko‘ring." },
      { status: 502 },
    );
  }
}
