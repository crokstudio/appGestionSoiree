import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  const origin = `${protocol}://${host}`;
  return {
    metadataBase: new URL(origin),
    title: { default: "Bande — Organise tes soirées", template: "%s · Bande" },
    description: "Invitations, organisation, chat, photos et dépenses au même endroit.",
    applicationName: "Bande",
    icons: { icon: "/og.png", shortcut: "/og.png" },
    openGraph: {
      type: "website",
      locale: "fr_BE",
      siteName: "Bande",
      title: "Bande — La soirée, sans la galère.",
      description: "Invitations, organisation, chat, photos et dépenses au même endroit.",
      images: [{ url: `${origin}/og.png`, width: 1732, height: 908, alt: "Bande — La soirée, sans la galère." }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Bande — La soirée, sans la galère.",
      description: "Invitations, organisation, chat, photos et dépenses au même endroit.",
      images: [`${origin}/og.png`],
    },
  };
}

export const viewport = { themeColor: "#694be2", colorScheme: "light" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
