import type { Metadata } from "next";
import Link from "next/link";
import AlbumClient from "./album-client";
import { entries, getChexolProjects, getCollection, Vehicle } from "@/lib/strapi";

export const metadata: Metadata = {
  title: "Chexol ishlari fotoalbomi — Avtochexol.uz",
  description: "Avtomobil modelini tanlab, ustaxonamizda tikilgan chexollar rasmlarini ko‘ring.",
};

export const instant = false;

export default async function PhotoAlbumPage() {
  const [projects, rawVehicles] = await Promise.all([
    getChexolProjects(1),
    getCollection("vehicles?populate[vehicleType]=true&pagination[pageSize]=100"),
  ]);
  const vehicleOptionsBySlug = new Map<string, { name: string; slug: string }>();
  for (const vehicle of entries<Vehicle>(rawVehicles)) {
    if (vehicle.name && vehicle.slug && !vehicleOptionsBySlug.has(vehicle.slug)) {
      vehicleOptionsBySlug.set(vehicle.slug, { name: vehicle.name, slug: vehicle.slug });
    }
  }
  const vehicleOptions = Array.from(vehicleOptionsBySlug.values());

  return (
    <main className="content-page">
      <header className="article-topbar">
        <Link className="logo" href="/">AVTO<span>CHEXOL</span><small>.UZ</small></Link>
        <nav className="content-page-nav" aria-label="Asosiy menyu">
          <Link href="/foto-albom" aria-current="page">Fotoalbom</Link>
          <Link href="/biz-haqimizda">Biz haqimizda</Link>
          <Link href="/">Bosh sahifa</Link>
        </nav>
      </header>
      <section className="album-page-content">
        <span className="eyebrow">USTAXONAMIZDAN NAMUNALAR</span>
        <h1>Chexol ishlari fotoalbomi</h1>
        <p className="album-intro">Avtomobilingizni tanlang va tayyor salon ishlarimiz rasmlarini ko‘ring.</p>
        <AlbumClient initialProjects={projects} vehicleOptions={vehicleOptions} />
      </section>
    </main>
  );
}
