import { SparkleClicks } from "@/components/sparkle-clicks";
import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope, IBM_Plex_Sans_Arabic, Noto_Naskh_Arabic, Caveat, Aref_Ruqaa } from "next/font/google";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n/provider";
import { dictionary, dir } from "@/lib/i18n";
import { requestLocale } from "@/lib/i18n/server";
import { QueryProvider } from "@/components/app/providers";
import { ServiceWorker } from "@/components/app/service-worker";
import { AuthLinkHandler } from "@/components/auth/auth-link-handler";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap", axes: ["opsz", "SOFT"] });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const plexArabic = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["400", "500", "600"], variable: "--font-plex-arabic", display: "swap" });
const caveat = Caveat({ subsets: ["latin"], weight: ["500"], variable: "--font-caveat", display: "swap" });
const ruqaa = Aref_Ruqaa({ subsets: ["arabic"], weight: ["400"], variable: "--font-ruqaa", display: "swap" });
const naskh = Noto_Naskh_Arabic({ subsets: ["arabic"], weight: ["400", "500"], variable: "--font-naskh", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const d = dictionary(await requestLocale());
  return {
    title: { default: d.app.name, template: `%s · ${d.app.name}` },
    description: d.app.tagline,
    applicationName: d.app.name,
    manifest: "/manifest.webmanifest",
    robots: { index: false, follow: false },
    appleWebApp: { capable: true, title: d.app.name, statusBarStyle: "black-translucent" },
    icons: { icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  themeColor: "#0b1030",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await requestLocale();
  return (
    <html lang={locale} dir={dir(locale)} className={`${fraunces.variable} ${manrope.variable} ${plexArabic.variable} ${naskh.variable} ${caveat.variable} ${ruqaa.variable}`}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:rounded-md focus:bg-cream focus:px-3 focus:py-2 focus:text-ink">
          {locale === "ar" ? "انتقل إلى المحتوى" : "Skip to content"}
        </a>
        <I18nProvider locale={locale}>
          <QueryProvider>{children}</QueryProvider>
          <AuthLinkHandler />
        </I18nProvider>
        <ServiceWorker />
        <SparkleClicks />
      </body>
    </html>
  );
}
