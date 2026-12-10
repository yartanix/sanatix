import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getLocale } from "next-intl/server";
import { SITE_URL } from "@/lib/constants";
import "@/styles/globals.css";

/**
 * Google AdSense. Unset (default) renders nothing — safe to ship ahead of
 * the AdSense account actually being approved. Once set (to this site's
 * publisher id, e.g. "ca-pub-2591617255330622"), this is also exactly the
 * "AdSense code snippet" Google's site-verification step asks to be
 * placed between <head></head> tags on every page — so setting the env
 * var and deploying is the whole "connect your site" step; no further
 * code change needed, just click "Verify" on the AdSense site page after.
 * (Ad placement/Auto ads is a separate, later step once the account is
 * approved — this alone doesn't yet show any ad.)
 *
 * Deliberately a plain <script> tag below, NOT next/script: next/script's
 * strategy="beforeInteractive" only emits a <link rel="preload"> in the
 * actual server-rendered HTML and injects the real <script> element later,
 * via Next's own runtime bootstrap — so the literal tag Google's
 * site-verification step scans the HTML source for is never there (this
 * was tried first and failed verification for exactly that reason,
 * confirmed by fetching the live page's raw HTML). A plain <script> in a
 * Server Component's JSX renders as literal static HTML, which is what
 * "paste this code between <head></head>" needs.
 */
const ADSENSE_CLIENT_ID = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Sanatix — Kids' Party Planning & Events Across the GCC",
    template: "%s",
  },
  description: "Plan your child's party with trusted venues and vendors, or book tickets to events across the GCC.",
  icons: {
    icon: "/icons/favicon.ico",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "Sanatix",
    description: "Light up your moments — أضئ لحظاتك",
    url: SITE_URL,
    siteName: "Sanatix",
    locale: "ar_SA",
    alternateLocale: "en_US",
    type: "website",
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Tajawal:wght@300;400;500;700;800;900&display=swap"
          rel="stylesheet"
        />
        {ADSENSE_CLIENT_ID && (
          // eslint-disable-next-line @next/next/no-sync-scripts -- literal
          // static <script> on purpose; see comment above ADSENSE_CLIENT_ID.
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`}
            crossOrigin="anonymous"
          />
        )}
      </head>
      <body className="bg-brand-warm-white text-brand-midnight antialiased">
        <NextIntlClientProvider messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
