import { connection } from "next/server";
import HomeClient from "./home-client";
import { loadSiteData } from "@/lib/strapi";

export const instant = false;

export default async function Home() {
  await connection();
  const data = await loadSiteData();
  return <HomeClient {...data} currentYear={new Date().getFullYear()} />;
}
