import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { masterPageMetadata } from "@/lib/queries/search-appearance";
import { launchesPath } from "@/lib/master-pages/sections/launches";
import { swapCity } from "@/lib/areas/emirates";
import { asLocale } from "@/lib/i18n/locales";
import { localeAlternates } from "@/lib/i18n/metadata";
import { LaunchesView } from "../launches-view";

/** /off-plan/launches/dubai — the same page as its parent, for Dubai. */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const locale = asLocale((await params).locale);
  const [metadata, tc] = await Promise.all([
    masterPageMetadata("launches", locale, {
      alternates: localeAlternates(launchesPath("dubai"), locale),
    }),
    getTranslations({ locale, namespace: "common" }),
  ]);
  // The All launches document's title and description, with the city swapped.
  const city = tc("emirates.dubai");
  const swap = (value: unknown): unknown => {
    if (typeof value === "string") return swapCity(value, city);
    if (!value || Object.getPrototypeOf(value) !== Object.prototype) {
      return value;
    }
    return Object.fromEntries(
      Object.entries(value as object).map(([k, v]) => [k, swap(v)]),
    );
  };
  return swap(metadata) as Metadata;
}

export const revalidate = 300;

export default async function DubaiLaunchesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const locale = asLocale((await params).locale);
  setRequestLocale(locale);
  return <LaunchesView locale={locale} emirate="dubai" />;
}
