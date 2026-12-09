import React, { Suspense } from "react";
import Script from "next/script";
import { GoogleTagManager } from "@next/third-parties/google";
import { Metadata } from "next";
import AppArmor from "@/components/client/app-armor";
import { draftMode } from "next/headers";
import { Bitter, DM_Sans } from "next/font/google";
import "@/styles/globals.css";
import { WebComponentsLoader } from "@/components/client/web-components-loader";
import { BackToTop } from "@uoguelph/react-components/back-to-top";
import { DraftModeBanner } from "@/components/client/draft-mode/draft-mode-banner";
import { Toaster } from "@uoguelph/react-components/toaster";
import ScrollToTop from "@/components/client/scroll-to-top";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: "variable",
});

const bitter = Bitter({
  subsets: ["latin"],
  weight: "variable",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://uoguelph.ca"),
  title: {
    template: "%s | University of Guelph",
    default: "University of Guelph - Improve Life",
  },
  description:
    "Discover excellence at the University of Guelph - a leading institution fostering innovation, world-class research, and personalized learning. Explore our diverse academic programs, cutting-edge facilities, and vibrant campus life. Join a community dedicated to shaping the future.",
  twitter: {
    card: "summary_large_image",
    creator: "@uofg",
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const gtmId =
    process.env.NODE_ENV === "development" && process.env.APP_ENV !== "live"
      ? process.env.NEXT_PUBLIC_GTM_ID_DEV
      : process.env.NEXT_PUBLIC_GTM_ID;
  const { isEnabled: isDraftMode } = await draftMode();

  return (
    <html lang="en" className="h-full scroll-smooth" data-scroll-behavior="smooth">
      <body className="flex flex-col min-h-full">
        {/* Reads the URL with usePathname, so it needs a Suspense boundary under Cache Components or it blocks
            prerendering. It renders nothing, so there's no fallback. (DraftModeBanner doesn't need one: it only
            renders in draft mode, which is never prerendered.) */}
        <Suspense fallback={null}>
          <ScrollToTop />
        </Suspense>
        <Toaster />

        {process.env.WEB_COMPONENTS_CDN_PROVIDER === "jsdelivr" ||
        process.env.WEB_COMPONENTS_CDN_PROVIDER === "unpkg" ? (
          <WebComponentsLoader
            cdn={{
              provider: process.env.WEB_COMPONENTS_CDN_PROVIDER,
              version: process.env.WEB_COMPONENTS_CDN_VERSION ?? "2.x.x",
            }}
          />
        ) : (
          <WebComponentsLoader />
        )}

        <Script src="https://kit.fontawesome.com/7993323d0c.js" crossOrigin="anonymous" strategy="lazyOnload" />

        {process.env.USE_TESTING_DATA !== "true" && <AppArmor />}

        {isDraftMode && <DraftModeBanner />}

        {children}

        <BackToTop />
      </body>

      {/* Analytics */}
      {gtmId && <GoogleTagManager gtmId={gtmId} />}
    </html>
  );
}
