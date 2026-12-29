import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { LEGACY_WORDPRESS_REDIRECTS } from "./lib/legacy-redirects";
import { ARCHIVED_GUIDE_REDIRECTS } from "./lib/archived-guides";
import { withLocaleRedirects } from "./lib/i18n/locale-redirects";
import { SITEMAP_BUILD_PATH } from "./lib/sitemap-path";

// Messages only — routing stays in proxy.ts, which was measured to serve the
// prerendered artifact rather than bypass ISR. See lib/i18n/request.ts.
const withNextIntl = createNextIntlPlugin("./lib/i18n/request.ts");

const supabaseHost = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host
      : null;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  /*
   * The outer bound on prerendering one route. Next's default is 60s, and two
   * deploys on 2026-09-03 died against it — a Cloudflare 522 in front of
   * Supabase, then a cascade of `took more than 60 seconds` across 17 `/ar`
   * routes. Neither was a code failure and a redeploy cleared both.
   *
   * The actual fix is `lib/supabase/resilient-fetch.ts`, which bounds each
   * request so a hung connection fails fast enough to be retried instead of
   * silently eating the whole budget. This number is the room that fix needs:
   * a page making sequential reads, each of which may spend up to its 75s
   * retry budget (`BUDGET_MS`), has to be able to finish inside it —
   * `lib/supabase/resilient-fetch.test.ts` reads this value and checks that
   * two such reads fit, so change them together. Raising the
   * budget alone would have fixed nothing — it would only have moved the same
   * failure 60 seconds later.
   *
   * It costs nothing on a healthy build: 837 pages prerendered in 90s means
   * the routes that matter finish in well under a second each.
   */
  staticPageGenerationTimeout: 180,
  // pdf.js checks uploaded mortgage documents on the server
  // (lib/mortgage-requests/server/verify.ts) and loads its worker module at
  // runtime; left unbundled, Node resolves it the way the tests do.
  serverExternalPackages: ["pdfjs-dist"],
  // The payment-plan PDF is drawn on Bazar's letterhead, read from disk at
  // request time (lib/pdf/letterhead.ts); a read the tracer can't see would
  // leave the file out of the function on Vercel.
  outputFileTracingIncludes: {
    // …and so are the Arabic PDF's fonts (lib/pdf/payment-plan-pdf.tsx).
    "/api/pdf/payment-plan": [
      "./lib/pdf/assets/letterhead-a4.jpg",
      "./lib/pdf/fonts/*.ttf",
    ],
  },
  images: {
    remotePatterns: supabaseHost
      ? [
          {
            protocol: "https",
            hostname: supabaseHost,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
    // How long the optimizer keeps an optimized variant before going back to
    // Supabase Storage for the original. Every one of those refetches is
    // billed as Supabase Cached Egress (Smart CDN), and the originals in the
    // `media` bucket average ~1.4 MB, so a short TTL is expensive: the org
    // blew its 5 GB/cycle cached-egress quota on the free plan. 31 days is
    // safe because the URL contains the storage object path — replacing an
    // asset means a new path, which misses the cache and re-optimizes.
    minimumCacheTTL: 2678400,
    // Next 16 allowlists `quality`: anything not in this array is a 400 from
    // the optimizer, so `quality={100}` needs the value declared here.
    //
    // There is no 75 in the list on purpose. An `<Image>` with no `quality`
    // asks for 75, and the loader snaps that to the closest allowed value
    // (next/dist/shared/lib/find-closest-quality.js) — so every photo on the
    // site is encoded at 90 without a prop on each of them. q75 was measured
    // at 37–39 dB PSNR against the source on production listing photos, and
    // read as soft on a retina screen; q90 is ~44 dB for about twice the
    // bytes. The originals are themselves Canva exports at roughly JPEG q40,
    // so a second pass at q75 compounded loss the files already carried.
    //
    // Floor plans ask for 100 explicitly — hairline walls and 10px dimension
    // labels, which a lossy pass smears and rings at 1:1.
    //
    // Changing this list changes every image URL, so each variant is
    // re-optimized once: a one-off spike in Supabase cached egress (see
    // minimumCacheTTL above). Don't churn it.
    qualities: [90, 100],
  },
  experimental: {
    // The root layout is `app/[locale]/layout.tsx`, a top-level dynamic
    // segment, so a URL that matches no route (`/fr/buy`, a typo'd path) has
    // no locale to resolve and therefore no layout to render `not-found.tsx`
    // into. Next names this exact case as the reason `global-not-found`
    // exists. Serves `app/global-not-found.tsx`.
    globalNotFound: true,
    serverActions: {
      // No file bytes travel through a server action any more — uploads go
      // browser → Supabase Storage on a signed URL (app/(admin)/admin/media/
      // _upload-actions.ts). This is headroom for large JSON payloads (page
      // section trees), and it is deliberately under Vercel's own 4.5 MB
      // request-body cap: a limit above that is fiction in production and only
      // hides the failure until deploy.
      bodySizeLimit: "4mb",
    },
  },
  // No other site may frame the CMS or the mortgage flow (the applicant's
  // pages, their secure links, a bank's package page): a framed page could be
  // dressed up to steer a click (docs/mortgage/SECURITY-REVIEW.md SR-15).
  // Nothing frames them here either — the CMS's own iframes are `srcDoc`
  // email previews. `X-Frame-Options` is for browsers that predate
  // `frame-ancestors`. `:path*` matches the bare path too.
  async headers() {
    const noFraming = [
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "X-Frame-Options", value: "DENY" },
    ];
    return ["/admin/:path*", "/ar/admin/:path*", "/mortgages/:path*", "/ar/mortgages/:path*"].map((source) => ({
      source,
      headers: noFraming,
    }));
  },
  // Sprint 13: portals expect `.xml` extensions in feed URLs. We host
  // the routes under cleaner segment names (no dots in folder names)
  // and rewrite the .xml-suffixed URLs onto them.
  async rewrites() {
    return [
      // Built elsewhere so Vercel refreshes it: see lib/sitemap-path.ts.
      { source: "/sitemap.xml", destination: SITEMAP_BUILD_PATH },
      {
        source: "/api/feeds/property-finder.xml",
        destination: "/api/feeds/property-finder",
      },
      {
        source: "/api/feeds/bayut.xml",
        destination: "/api/feeds/bayut",
      },
    ];
  },
  // BF-6: /verify-otp was always a magic-link form (the path name implied
  // OTP entry but the action sends a magic link). Renamed to /magic-link;
  // permanent redirect from the legacy URL keeps emailed deep-links live.
  //
  // Client nav restructure: the areas index is back to "Areas" + /areas.
  // Permanent redirects keep the interim /communities links (brand footer,
  // bookmarks, backlinks, search results) resolving to the new path.
  //
  // Every rule below is written once, unprefixed, and `withLocaleRedirects`
  // gives it an `/ar` twin. Without that wrapper a rule only ever covered
  // English: `/communities/yas-island` redirected and `/ar/communities/yas-island`
  // 404'd, which is exactly what the Arabic footer was walking into. Write new
  // rules unprefixed and the locale halves take care of themselves.
  async redirects() {
    return withLocaleRedirects([
      // Customer accounts were removed. These paths were the customer auth
      // surface; anything still pointing at them — bookmarks, old emails,
      // lib/auth's anonymous fallback — lands on the staff door rather than
      // a 404, which is the only sign-in that still exists.
      {
        source: "/sign-in",
        destination: "/admin/login",
        permanent: true,
      },
      {
        source: "/sign-up",
        destination: "/admin/login",
        permanent: true,
      },
      {
        source: "/magic-link",
        destination: "/admin/login",
        permanent: true,
      },
      {
        source: "/reset-password",
        destination: "/admin/login",
        permanent: true,
      },
      {
        source: "/verify-otp",
        destination: "/admin/login",
        permanent: true,
      },
      {
        source: "/communities",
        destination: "/areas",
        permanent: true,
      },
      // The QR scan destination moved from /contact-us/qr to /contact-qr.
      // This redirect is what keeps any code already printed, displayed or
      // shared on the old URL working — a QR code cannot be re-issued once it
      // is on a card or a window, so this has to stay indefinitely.
      {
        source: "/contact-us/qr",
        destination: "/contact-qr",
        permanent: true,
      },
      // /contact-us itself never existed — the contact page is /contact — but
      // it reads like a real page and gets typed or guessed, and it was the
      // parent of the old QR path. Send it to /contact rather than 404.
      //
      // Exact match, so it does not swallow /contact-us/qr above; Next.js does
      // not treat `source` as a prefix. Order is irrelevant for two exact
      // sources, but the QR rule is first because it is the load-bearing one.
      {
        source: "/contact-us",
        destination: "/contact",
        permanent: true,
      },
      {
        source: "/communities/:slug*",
        destination: "/areas/:slug*",
        permanent: true,
      },
      // Guides taken off the site: lib/archived-guides.ts.
      ...ARCHIVED_GUIDE_REDIRECTS,
      /*
       * The WordPress site this one replaced. Last, so nothing above can be
       * shadowed by a catch-all in there, and in its own module because it is
       * a map of a dead URL space rather than a decision about this one —
       * see lib/legacy-redirects.ts for what is evidence and what is
       * inference.
       */
      ...LEGACY_WORDPRESS_REDIRECTS,
    ]);
  },
};

export default withNextIntl(nextConfig);
