import { cookies } from "next/headers";
import Link from "next/link";
import { forbidden, redirect } from "next/navigation";
import {
  ACCESS_COOKIE,
  fetchBusinessAdminProfile,
  isBusinessAdminProfile,
} from "@/lib/business-admin-auth";
import BusinessModules from "./modules";

export const metadata = { title: "Biznes boshqaruvi — AvtoChexol.uz" };
export const instant = false;

export default async function BusinessAdminPage() {
  const accessToken = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!accessToken) redirect("/business-admin/login");

  let response: Response;
  try {
    response = await fetchBusinessAdminProfile(accessToken);
  } catch (error) {
    console.error("Biznes boshqaruvi sessiyasini tekshirib bo‘lmadi:", error);
    throw new Error("Kirish xizmati hozircha ishlamayapti.");
  }
  if (response.status === 401) {
    redirect("/api/business-admin/refresh?next=%2Fbusiness-admin");
  }
  if (response.status === 403) forbidden();
  if (!response.ok) throw new Error("Biznes boshqaruvi ma’lumotlarini yuklab bo‘lmadi.");

  const payload: unknown = await response.json();
  const profileValue =
    typeof payload === "object" && payload !== null && "data" in payload
      ? payload.data
      : null;
  if (!isBusinessAdminProfile(profileValue)) {
    throw new Error("Admin sessiyasi javobi noto‘g‘ri.");
  }

  return (
    <main className="business-admin-shell">
      <header className="business-admin-header">
        <Link className="logo" href="/">AVTOCHEXOL<span>.UZ</span></Link>
        <form action="/api/business-admin/logout" method="post">
          <button className="button button-outline button-small" type="submit">Chiqish</button>
        </form>
      </header>
      <section className="business-admin-welcome">
        <span className="eyebrow">XUSUSIY BIZNES BOSHQARUVI</span>
        <h1>Xush kelibsiz{profileValue.firstname ? `, ${profileValue.firstname}` : ""}.</h1>
        <p>Sessiya serverda tasdiqlandi. Mijozlar, buyurtmalar, ombor va moliyani shu yerdan boshqaring.</p>
        <span className="business-admin-role">
          {profileValue.role === "admin" ? "Administrator" : "Operator"}
        </span>
      </section>
      <BusinessModules />
    </main>
  );
}
