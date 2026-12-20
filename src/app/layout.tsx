import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/fraunces";
import "./globals.css";
import { SnowDusting } from "@/components/SnowDusting";

const siteUrl = (process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");

const description =
  "Know who is safe, who needs help and who has not checked in during a cold snap, snowstorm or power cut. Winter Watch helps streets look out for each other.";

const shareImage = {
  url: "/og.png",
  width: 1200,
  height: 630,
  alt: "Winter Watch: a snowy street at dusk with warm lit windows, and check-in counts for safe, need help and not checked in.",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Winter Watch — neighbours checking in",
    template: "%s · Winter Watch",
  },
  description,
  applicationName: "Winter Watch",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: "Winter Watch",
    locale: "en_GB",
    url: "/",
    title: "Winter Watch — neighbours checking in",
    description,
    images: [shareImage],
  },
  twitter: {
    card: "summary_large_image",
    title: "Winter Watch — neighbours checking in",
    description,
    images: [{ url: shareImage.url, alt: shareImage.alt }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f2740",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        {children}
        {/* Decorative snow dusting on [data-snow] edges. Pointer-events: none, so it never blocks a control. */}
        <SnowDusting />
      </body>
    </html>
  );
}
