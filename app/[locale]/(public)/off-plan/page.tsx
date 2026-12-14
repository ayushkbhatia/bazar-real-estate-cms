import { getTranslations, setRequestLocale } from "next-intl/server";
import * as React from "react";
import type { Metadata } from "next";
import Link from "@/components/i18n/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listPublishedDevelopments } from "@/lib/queries/developments";
import {
  applyOffplanAreaOrder,
  buildOffplanMap,
  offplanRailItems,
  parseGroupLimit,
} from "@/lib/queries/offplan-map";
import { getDevelopmentCoordsBulk } from "@/lib/queries/development-extras";
import {
  listAreaCentroids,
  listAreaEmirates,
  listAreaHeroImages,
} from "@/lib/queries/area-map";
import {
  EMIRATE_SLUGS,
  emirateMessageKey,
  swapCity,
} from "@/lib/areas/emirates";
import { MHero } from "../_components/marketing/m-hero";
import { SectionHead } from "../_components/marketing/section-head";
import { PropTypeGrid } from "../_components/marketing/prop-type-grid";
import { AreaList, type AreaRow } from "../_components/marketing/area-list";
import { CardRail } from "../_components/marketing/card-rail";
import { DevelopmentCard } from "../_components/marketing/development-card";
import { WhyBand } from "../_components/marketing/why-band";
import { Faq } from "../_components/marketing/faq";
import { getMasterPageContent } from "@/lib/queries/master-pages";
import { getForm } from "@/lib/queries/forms";
import { OFFPLAN_LAUNCH_COUNT } from "../_components/marketing/counts";
import {
  faqPairs,
  img,
  list,
  statPairs,
  str,
} from "@/lib/master-pages";
import {
  LAUNCHES_PATH,
  launchesPath,
} from "@/lib/master-pages/sections/launches";
import { OffplanMapExplorer } from "../_components/off-plan/offplan-map-explorer";
import { ProjectInterestForm } from "../_components/off-plan/project-interest-form";
import { masterPageMetadata } from "@/lib/queries/search-appearance";
import { asLocale } from "@/lib/i18n/locales";
import { localeAlternates } from "@/lib/i18n/metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  // Title and description are CMS-owned: Pages & blocks → this page →
  // Search appearance. Unedited, they fall back to the strings that used
  // to be the literal here, now in MASTER_PAGE_SEO_DEFAULTS.
  const locale = asLocale((await params).locale);
  return masterPageMetadata("off-plan", locale,
  {
    alternates: localeAlternates("/off-plan", locale),
  });
}

export const revalidate = 300;

const SECTION = "px-4 md:px-12 py-14 md:py-20 border-t border-bz-border";

// Old deep-links (/off-plan?type=apartment) are redirected to /off-plan/search
// by proxy.ts. No `searchParams` here — reading it would make the route fully
// dynamic and discard the `revalidate = 300` above.
export default async function NewProjectsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  // Before any other await. `getMasterPageContent` resolves its locale from
  // the request, and without this `getLocale()` has nothing to resolve — the
  // page renders English content under `lang="ar"` in an RTL layout, which is
  // the failure `lib/i18n/current.ts` describes: it looks finished.
  const locale = asLocale((await params).locale);
  setRequestLocale(locale);
  // The map rail is a client component and `pages` a server-only catalogue,
  // so its words are translated here and handed down.
  const tp = await getTranslations({ locale, namespace: "pages" });
  const tc = await getTranslations({ locale, namespace: "common" });

  const [content, developments, interestForm] = await Promise.all([
    getMasterPageContent("off-plan"),
    listPublishedDevelopments(),
    getForm("offplan_project_interest"),
  ]);
  // Curated in the New Projects master page; a pick that no longer resolves
  // (unpublished, renamed, deleted) is dropped rather than rendered as a card
  // linking nowhere. Empty ⇒ the most recent published projects.
  const launchPicks = list<Record<string, unknown>>(
    content.section("launches")?.values ?? {},
    "projects",
  )
    .filter((p) => p.enabled !== false)
    .map((p) => (typeof p.slug === "string" ? p.slug : ""))
    .filter(Boolean);
  const bySlug = new Map(developments.map((d) => [d.slug, d]));
  const picked = launchPicks
    .map((slug) => bySlug.get(slug))
    .filter((d): d is (typeof developments)[number] => d !== undefined);
  const featuredDevs =
    picked.length > 0 ? picked : developments.slice(0, OFFPLAN_LAUNCH_COUNT);
  // Each project's own pin (Pages → Developments → <project> → Location) is
  // what puts it in the right spot on the map; an unplaced project still falls
  // back to its area centroid. Fetched here rather than folded into
  // INDEX_FIELDS so the other consumers of that list don't carry `meta`.
  const [projectCoords, areaCentroids, areaImages, areaEmirates] =
    await Promise.all([
    getDevelopmentCoordsBulk(developments.map((d) => d.id)),
    listAreaCentroids(),
    listAreaHeroImages(),
    listAreaEmirates(),
  ]);
  const rawMap = buildOffplanMap(
    developments,
    projectCoords,
    areaCentroids,
    areaImages,
    areaEmirates,
  );
  /*
   * The communities list, as edited in Pages & blocks → New Projects →
   * Locations (its defaults are the shipped rows, Arabic folded from the
   * shared store). No listing count any more, at the client's request (Oct
   * 2026): a row links into the off-plan search for its area instead.
   */
  const locationItems = list<Record<string, unknown>>(
    content.section("locations")?.values ?? {},
    "items",
  ).filter((i) => i.enabled !== false);
  const areas: AreaRow[] = locationItems.map((i, n) => {
    const slug = typeof i.slug === "string" ? i.slug.trim() : "";
    const href = typeof i.href === "string" ? i.href.trim() : "";
    return {
      num: n + 1,
      name: typeof i.name === "string" ? i.name : "",
      tagline: typeof i.tagline === "string" ? i.tagline : "",
      about: typeof i.about === "string" ? i.about : "",
      href:
        href ||
        (slug
          ? `/off-plan/search?area=${encodeURIComponent(slug)}`
          : "/off-plan/search"),
    };
  });

  // Copy, links, images and section order come from
  // /admin/pages/master/off-plan; untouched fields fall back to the defaults
  // in lib/master-pages, which are this page's original copy.
  const hero = content.section("hero")?.values ?? {};
  const types = content.section("prop_types")?.values ?? {};
  const launches = content.section("launches")?.values ?? {};
  const mapCopy = content.section("map")?.values ?? {};
  // Rail settings from the master page. A blank cap means every published
  // project in the area stays on the rail, which is what the page did before
  // the rail existed.
  const groupLimit = parseGroupLimit(str(mapCopy, "group_limit"));
  const groupCtaLabel = str(mapCopy, "group_cta_label");
  // Curated area order. Left empty, areas stay busiest-first — which means
  // publishing one project into a quiet community re-shuffles the chips and
  // the rail. The list pins the ones the client cares about; the rest follow.
  const { pins, dots, groups, options } = applyOffplanAreaOrder(
    rawMap,
    list<Record<string, unknown>>(mapCopy, "areas"),
  );
  // What the map's Abu Dhabi / Dubai toggle switches between: the section's
  // words with the city's name swapped in, and that city's totals.
  const emirateViews = Object.fromEntries(
    EMIRATE_SLUGS.map((slug) => {
      const city = tc(emirateMessageKey(slug));
      const count = groups
        .filter((g) => g.emirate === slug)
        .reduce((n, g) => n + g.count, 0);
      const body = str(mapCopy, "body");
      return [
        slug,
        {
          heading: swapCity(
            str(mapCopy, "heading") ?? "Explore new projects across Abu Dhabi.",
            city,
          ),
          body: body ? swapCity(body, city) : null,
          allLabel: swapCity(str(mapCopy, "all_label") ?? "", city),
          allCount: count,
          allCountLabel: tp("launches.projects", { count }),
          // The rail holds projects, so its "view every launch" opens every
          // project — not the property search, which lists units. An area's
          // own link below still narrows that search to the area.
          allViewAllHref:
            slug === "abu-dhabi" ? LAUNCHES_PATH : launchesPath(slug),
        },
      ];
    }),
  );
  // One flat list: an area is a filter over the rail, not a rail of its own,
  // so each project is server-rendered exactly once.
  const railItems = offplanRailItems(groups, groupLimit);
  const locations = content.section("locations")?.values ?? {};
  const why = content.section("why")?.values ?? {};
  const faq = content.section("faq")?.values ?? {};
  const interest = content.section("interest_form")?.values ?? {};
  const heroImage = img(hero, "image");
  const interestImage = img(interest, "image");

  const heroTitle = (str(hero, "title") ?? "").split("\n");
  const faqs = faqPairs(faq);
  const typeItems = list<Record<string, unknown>>(types, "items").map((t) => ({
    name: String(t.name ?? ""),
    desc: String(t.desc ?? ""),
    cta: String(t.cta ?? ""),
    href: String(t.href ?? "/off-plan/search"),
    img: typeof t.img === "string" ? t.img : undefined,
    imgUrl: imageUrlOf(t.image),
    imgAlt: imageAltOf(t.image),
  }));

  const nodes: Record<string, React.ReactNode> = {
    hero: (
      <MHero
        key="hero"
        eyebrow={str(hero, "eyebrow") ?? ""}
        title={
          <>
            {heroTitle.map((line, i) => (
              <span key={i}>
                {line}
                {i < heroTitle.length - 1 ? <br /> : null}
              </span>
            ))}
          </>
        }
        sub={str(hero, "sub") ?? ""}
        image={heroImage?.label ?? ""}
        imageUrl={heroImage?.url ?? null}
        imageAlt={heroImage?.alt ?? null}
        tall
        kicker={statPairs(hero)}
      />
    ),

    prop_types:
      typeItems.length > 0 ? (
        <section key="prop_types" className={SECTION}>
          <SectionHead
            eyebrow={str(types, "eyebrow") ?? ""}
            title={str(types, "heading") ?? ""}
            sub={str(types, "body") ?? undefined}
            size={40}
            className="mb-9"
          />
          <PropTypeGrid cols={5} aspect="3/4" mobileCols={2} items={typeItems} />
        </section>
      ) : null,

    map:
      groups.length > 0 ? (
        <OffplanMapExplorer
          key="map"
          areas={pins}
          dots={dots}
          eyebrow={str(mapCopy, "eyebrow") ?? undefined}
          emirates={emirateViews}
          railCopy={{
            viewAllIn: tp.raw("offPlan.rail.viewAllIn") as string,
            previous: tp.raw("offPlan.rail.previous") as string,
            more: tp.raw("offPlan.rail.more") as string,
            track: tp.raw("offPlan.rail.track") as string,
          }}
          showAllLabel={
            str(mapCopy, "show_all_label") ?? tp("offPlan.rail.showAll")
          }
          // The rail holds projects, so its "view every launch" opens every
          // project — not the property search, which lists units. An area's
          // own link below still narrows that search to the area.
          allViewAllLabel={str(mapCopy, "all_cta_label")}
          groups={groups.map((g) => ({
            slug: g.slug,
            name: g.name,
            emirate: g.emirate,
            // The true published total, not the number of cards on the rail —
            // it is what makes the "view all" link mean something.
            count: g.count,
            countLabel: tp("launches.projects", { count: g.count }),
            viewAllHref: `/off-plan/search?area=${encodeURIComponent(g.slug)}`,
            // {name} becomes the area's name; blank falls back to the
            // catalogue's "View all in {name}" inside the rail.
            viewAllLabel: groupCtaLabel?.replaceAll("{name}", g.name) ?? null,
          }))}
          cards={railItems.map(({ development, areaSlug }) => ({
            key: development.id,
            areaSlug,
            node: <DevelopmentCard key={development.id} d={development} />,
          }))}
        />
      ) : null,

    launches:
      featuredDevs.length > 0 ? (
        <section key="launches" className={SECTION + " bg-bz-surface-2"}>
          <div className="flex flex-wrap justify-between items-end gap-4 mb-9">
            <SectionHead
              eyebrow={str(launches, "eyebrow") ?? ""}
              title={str(launches, "heading") ?? ""}
              sub={str(launches, "body") ?? undefined}
              size={40}
            />
            {str(launches, "cta_label") ? (
              <Button asChild className="bg-bz-accent text-bz-accent-fg hover:bg-bz-accent-hover">
                <Link href={str(launches, "cta_href") ?? "/developments"}>
                  {str(launches, "cta_label")}
                  <ArrowRight size={15} strokeWidth={1.7} />
                </Link>
              </Button>
            ) : null}
          </div>
          {/*
            A grid from `md`, a swipe rail below it. Six cards in one column
            came to 3,209px on a 390px phone — a third of the page — and the
            rail is one screen with the next card always half in view. See
            `card-rail.tsx`. */}
          <CardRail
            label={str(launches, "heading") ?? ""}
            items={featuredDevs.map((d) => ({
              key: d.id,
              node: <DevelopmentCard key={d.id} d={d} />,
            }))}
          />
        </section>
      ) : null,

    locations: (
      <section key="locations" className={SECTION}>
        <SectionHead
          eyebrow={str(locations, "eyebrow") ?? ""}
          title={str(locations, "heading") ?? ""}
          sub={str(locations, "body") ?? undefined}
          size={40}
          className="mb-9"
        />
        <AreaList
          areas={areas}
          ctaLabel={str(locations, "cta_label") ?? undefined}
        />
      </section>
    ),

    why: (
      <WhyBand
        key="why"
        wide
        title={str(why, "why_title") ?? ""}
        body={str(why, "why_body") ?? ""}
        stats={statPairs(why)}
      />
    ),

    interest_form:
      options.length > 0 && interestForm.enabled ? (
        <ProjectInterestForm
          key="interest_form"
          form={interestForm}
          projects={options}
          imageUrl={interestImage?.url ?? null}
          imageAlt={interestImage?.alt ?? null}
          imageLabel={interestImage?.label ?? null}
          eyebrow={str(interest, "eyebrow")}
          heading={str(interest, "heading")}
          body={str(interest, "body")}
        />
      ) : null,

    faq:
      faqs.length > 0 ? (
        <section
          key="faq"
          className="px-4 md:px-12 py-14 md:py-20 border-t border-bz-border"
        >
          <SectionHead
            eyebrow={str(faq, "faq_eyebrow") ?? ""}
            title={str(faq, "faq_title") ?? ""}
            size={40}
            className="mb-8"
          />
          <Faq items={faqs} />
        </section>
      ) : null,
  };

  return (
    <div className="bg-bz-bg">
      {content.order.map((key) => (
        <React.Fragment key={key}>{nodes[key] ?? null}</React.Fragment>
      ))}
    </div>
  );
}

function imageUrlOf(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const url = (value as { url?: unknown }).url;
  return typeof url === "string" && url ? url : null;
}

function imageAltOf(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const alt = (value as { alt?: unknown }).alt;
  return typeof alt === "string" && alt ? alt : null;
}
