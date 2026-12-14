import { setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { masterPageMetadata } from "@/lib/queries/search-appearance";
import { LAUNCHES_PATH } from "@/lib/master-pages/sections/launches";
import { asLocale } from "@/lib/i18n/locales";
import { localeAlternates } from "@/lib/i18n/metadata";
import { LaunchesView } from "./launches-view";

/**
 * /off-plan/launches — Abu Dhabi's launches. Where the "View every launch"
 * link above the New Projects rail leads; see launches-view.tsx.
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  // Title and description are CMS-owned: Pages & blocks → All launches →
  // Search appearance. Unedited, they fall back to MASTER_PAGE_SEO_DEFAULTS.
  const locale = asLocale((await params).locale);
  return masterPageMetadata("launches", locale, {
    alternates: localeAlternates(LAUNCHES_PATH, locale),
  });
}

// The sibling master pages' interval. Saves revalidate on demand; this is what
// picks up a project published or edited elsewhere in the CMS.
export const revalidate = 300;

export default async function LaunchesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  // Before any other await, for the reason off-plan/page.tsx gives: the
  // content reads resolve their locale from the request.
  const locale = asLocale((await params).locale);
  setRequestLocale(locale);
  return <LaunchesView locale={locale} emirate="abu-dhabi" />;
}
