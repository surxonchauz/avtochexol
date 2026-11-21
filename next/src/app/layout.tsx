import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://avtochexol.uz"),
  title: {
    default: "AvtoChexol.uz — avtomobil salonini tikish va ta'mirlash",
    template: "%s — AvtoChexol.uz",
  },
  description:
    "Surxondaryo, Angor shahrida avtomobil chexoli, shumoizolyatsiya, salon poligi, rul va potolok tikish xizmatlari.",
  keywords: ["avtochexol", "avtomobil chexoli", "avtosalon tikish", "shumoizolyatsiya", "Angor", "Surxondaryo"],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "uz_UZ",
    url: "/",
    siteName: "AvtoChexol.uz",
    title: "AvtoChexol.uz — avtomobil salonini tikish",
    description: "Avtomobil salonini tikish, shumoizolyatsiya va salon poligi xizmatlari.",
  },
  twitter: {
    card: "summary_large_image",
    title: "AvtoChexol.uz",
    description: "Avtomobil salonini tikish va ta'mirlash xizmatlari.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "AutoRepair",
    "@id": "https://avtochexol.uz/#avto-chexol",
    name: "AvtoChexol.uz",
    url: "https://avtochexol.uz",
    telephone: "+998958049669",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Angor",
      addressRegion: "Surxondaryo viloyati",
      addressCountry: "UZ",
    },
  };

  return (
    <html lang="uz">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        {children}
      </body>
    </html>
  );
}
