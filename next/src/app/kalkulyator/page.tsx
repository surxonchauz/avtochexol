import { connection } from "next/server";
import type { Metadata } from "next";
import { getCollection, Vehicle } from "@/lib/strapi";
import CalculatorClient from "./calculator-client";

export const metadata: Metadata = {
  title: "Narx kalkulyatori — Avtochexol.uz",
  description: "Avtomobil xizmatlari va qo‘shimcha ishlar uchun tezkor hisob-kitob.",
};

export const instant = false;

export default async function CalculatorPage() {
  const vehicles = await getCollection<Vehicle>(
    "vehicles?populate[vehicleType]=true&populate[prices][populate][service]=true&sort[0]=sortOrder:asc&pagination[pageSize]=100",
  );
  await connection();
  const generatedAt = new Intl.DateTimeFormat("uz-UZ", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Tashkent",
  }).format(new Date());
  return <CalculatorClient vehicles={vehicles} generatedAt={generatedAt} />;
}
