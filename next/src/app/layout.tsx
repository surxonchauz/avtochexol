import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Avtochexol.uz — avtosalon ta'mirlash",
  description:
    "Surxondaryo, Angor shahrida shumoizolyatsiya, avtomobil chexollari, salon poliklari va interyer xizmatlari.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uz">
      <body>{children}</body>
    </html>
  );
}
