import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { currentLocale } from "@/lib/i18n/current";
import { localiseRow } from "@/lib/i18n/localise";
import { type Locale } from "@/lib/i18n/locales";
import { mediaPublicUrl } from "@/lib/media";
import { attachImageUrls } from "@/lib/queries/section-images";
import {
  parseStoredSections,
  resolveSections,
  type ResolvedSection,
} from "@/lib/master-pages";
import {
  agentPageDef,
  areaPageDef,
  developmentPageDef,
  subPageSlug,
  type SubPageKind,
} from "@/lib/master-pages/subpages";
import { LIBRARY_SECTIONS } from "@/lib/master-pages/library";
import { SEARCH_HEADERS } from "@/lib/master-pages/search-headers";
import { LISTED_PAGE_FAQS } from "@/lib/master-pages/page-faqs";

export type SubPageContent = {
  sections: ResolvedSection[];
  section: (key: string) => ResolvedSection | null;
  /** Section keys that should render, in the editor's order. */
  enabled: Set<string>;
  order: string[];
  isOn: (key: string) => boolean;
  usingDefaults: boolean;
};

function build(
  sections: ResolvedSection[],
  usingDefaults: boolean,
): SubPageContent {
  const byKey = new Map(sections.map((s) => [s.key, s]));
  const enabled = new Set(sections.filter((s) => s.enabled).map((s) => s.key));
  return {
    sections,
    section: (key) => byKey.get(key) ?? null,
    enabled,
    order: sections.filter((s) => s.enabled).map((s) => s.key),
    // A section the document has never heard of renders — new template
    // sections shouldn't need a save before they appear.
    isOn: (key) => (byKey.has(key) ? enabled.has(key) : true),
    usingDefaults,
  };
}

/**
 * Which language the sections come back in.
 *
 * Both loaders took no locale and `resolveSections` defaults to English, so
 * every `/ar/areas/<slug>` and `/ar/developments/<slug>` rendered its section
 * document in English no matter what Arabic was stored — 44 routes, and the
 * two biggest per-record surfaces on the site.
 *
 * The same functions feed the CMS editors, where the consequence was worse
 * than a wrong language. `applyLocale` strips every `_ar` key on the way out,
 * so the editor received values with no Arabic in them, rendered its Arabic
 * inputs blank, and wrote that blank back on save — silently destroying
 * whatever the client had typed. `admin/pages/master/[key]` already passed
 * "bilingual" for exactly this reason; the sub-page editors were never given
 * the option.
 */

/**
 * Section document for one development page. Cookie-free client, like the
 * master pages: `/developments/[slug]` is public content and reading cookies
 * would drop it out of ISR.
 */
export async function getDevelopmentPageContent(
  record: { name: string; slug: string },
  /** Pass "bilingual" from an editor; omit on a public page. */
  locale?: Locale | "bilingual",
): Promise<SubPageContent> {
  const fold = locale ?? (await currentLocale());
  const def = developmentPageDef(record);
  if (!isSupabaseConfigured) return build(resolveSections(def, null, fold), true);

  try {
    const supabase = createSupabasePublicClient();
    const { data, error } = await supabase
      .from("pages")
      .select("blocks")
      .eq("slug", subPageSlug("development", record.slug))
      .maybeSingle();
    if (error || !data) return build(resolveSections(def, null, fold), true);

    const stored = parseStoredSections(data.blocks);
    const sections = resolveSections(def, stored, fold);
    // Without this every picked image resolves to a null URL and the section
    // silently falls back to its record media — which is what made the
    // renders gallery look dormant after an upload.
    await attachImageUrls(sections);
    return build(sections, stored === null);
  } catch (error) {
    console.error(`[subpages] failed to load "${record.slug}"`, error);
    return build(resolveSections(def, null, fold), true);
  }
}

/**
 * Section document for one area guide. Same contract as the development
 * variant — cookie-free read, defaults when there's nothing stored.
 */
export async function getAreaPageContent(
  record: { name: string; slug: string },
  /** Pass "bilingual" from an editor; omit on a public page. */
  locale?: Locale | "bilingual",
): Promise<SubPageContent> {
  const fold = locale ?? (await currentLocale());
  const def = areaPageDef(record);
  if (!isSupabaseConfigured) return build(resolveSections(def, null, fold), true);

  try {
    const supabase = createSupabasePublicClient();
    const { data, error } = await supabase
      .from("pages")
      .select("blocks")
      .eq("slug", subPageSlug("area", record.slug))
      .maybeSingle();
    if (error || !data) return build(resolveSections(def, null, fold), true);

    const stored = parseStoredSections(data.blocks);
    const sections = resolveSections(def, stored, fold);
    await attachImageUrls(sections);
    return build(sections, stored === null);
  } catch (error) {
    console.error(`[subpages] failed to load area "${record.slug}"`, error);
    return build(resolveSections(def, null, fold), true);
  }
}

/**
 * Section document for one advisor's profile — which bands show, and any
 * wording that differs from the shared profile copy. Same contract as the
 * development and area variants.
 *
 * Keyed by the advisor's `user_id`, not their slug. A slug is editable on the
 * team record, and a document filed under the old one would be orphaned by the
 * rename — the advisor's page silently reverting to the shared defaults with
 * nothing to say why. The user id never changes.
 */
export async function getAgentPageContent(
  record: { user_id: string; name: string; slug: string },
  /** Pass "bilingual" from an editor; omit on a public page. */
  locale?: Locale | "bilingual",
): Promise<SubPageContent> {
  const fold = locale ?? (await currentLocale());
  const def = agentPageDef(record);
  if (!isSupabaseConfigured) return build(resolveSections(def, null, fold), true);

  try {
    const supabase = createSupabasePublicClient();
    const { data, error } = await supabase
      .from("pages")
      .select("blocks")
      .eq("slug", agentPageSlug(record.user_id))
      .maybeSingle();
    if (error || !data) return build(resolveSections(def, null, fold), true);

    const stored = parseStoredSections(data.blocks);
    // No media fields in an advisor's document — the portrait is the team
    // record's — so `attachImageUrls` has nothing to resolve.
    return build(resolveSections(def, stored, fold), stored === null);
  } catch (error) {
    console.error(`[subpages] failed to load advisor "${record.slug}"`, error);
    return build(resolveSections(def, null, fold), true);
  }
}

/** The `pages.slug` one advisor's document lives at. */
export function agentPageSlug(userId: string): string {
  return subPageSlug("agent", userId);
}

export type AreaSubPageRow = {
  id: string;
  name: string;
  slug: string;
  kind: string;
  parent_id: string | null;
  hero_image_id: string | null;
  edited: boolean;
};

/** Admin: every area that has (or could have) a guide page. */
export async function listAreaSubPages(): Promise<AreaSubPageRow[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = createSupabasePublicClient();

  const [{ data: rows }, { data: pages }] = await Promise.all([
    supabase
      .from("areas")
      .select("id, name, slug, kind, parent_id, hero_image_id")
      .order("name", { ascending: true }),
    supabase
      .from("pages")
      .select("slug")
      .like("slug", `${subPageSlug("area", "")}%`),
  ]);

  const editedSlugs = new Set(
    (pages ?? []).map((p) => p.slug.split("/").slice(2).join("/")),
  );

  return (rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    kind: r.kind,
    parent_id: r.parent_id,
    hero_image_id: r.hero_image_id,
    edited: editedSlugs.has(r.slug),
  }));
}

/** Admin: every development that has (or could have) a sub-page. */
export type SubPageRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  published_at: string | null;
  hero_image_id: string | null;
  developer: string | null;
  area: string | null;
  handover_date: string | null;
  total_units: number | null;
  starting_price: number | null;
  bedrooms_text: string | null;
  /** Whether a section document has been saved for it. */
  edited: boolean;
};

export async function listDevelopmentSubPages(
  kind: SubPageKind = "development",
): Promise<SubPageRow[]> {
  if (!isSupabaseConfigured) return [];
  // The signed-in editor's session, not the anonymous client: RLS shows anon
  // only published developments, so every draft — a project saved in the
  // builder but not yet published — was missing from this list while its slug
  // was already taken (client, Oct 2026). Admin-only caller.
  const supabase = await createSupabaseServerClient();

  const [{ data: rows }, { data: pages }] = await Promise.all([
    supabase
      .from("developments")
      .select(
        "id, name, slug, status, published_at, hero_image_id, handover_date, total_units, starting_price, bedrooms_text, developers:developer_id(name), areas:area_id(name)",
      )
      .order("name", { ascending: true }),
    supabase
      .from("pages")
      .select("slug")
      .like("slug", `${subPageSlug(kind, "")}%`),
  ]);

  const editedSlugs = new Set(
    (pages ?? []).map((p) => p.slug.split("/").slice(2).join("/")),
  );

  type Row = {
    id: string;
    name: string;
    slug: string;
    status: string;
    published_at: string | null;
    hero_image_id: string | null;
    handover_date: string | null;
    total_units: number | null;
    starting_price: number | null;
    bedrooms_text: string | null;
    developers: { name: string } | null;
    areas: { name: string } | null;
  };

  return ((rows ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    status: r.status,
    published_at: r.published_at,
    hero_image_id: r.hero_image_id,
    developer: r.developers?.name ?? null,
    area: r.areas?.name ?? null,
    handover_date: r.handover_date,
    total_units: r.total_units,
    starting_price: r.starting_price,
    bedrooms_text: r.bedrooms_text,
    edited: editedSlugs.has(r.slug),
  }));
}

/**
 * How many records back each sub-page kind — the count on the Pages index
 * blocks. One query per record-backed kind.
 *
 * `section` is counted from the registry rather than queried: a library section
 * exists because code declares it, and its document is created on first save,
 * so counting rows would report zero for a section that is live and rendering.
 */
export async function countSubPagesByKind(): Promise<
  Partial<Record<SubPageKind, number>>
> {
  // Both are registry-backed rather than record-backed: their count is how
  // many entries the code declares, and it is the same with or without a
  // database.
  const sections = LIBRARY_SECTIONS.length;
  const search = SEARCH_HEADERS.length;
  const faq = LISTED_PAGE_FAQS.length;
  if (!isSupabaseConfigured) return { section: sections, search, faq };
  // Staff session, so the development count includes drafts — the list it
  // links to shows them. Admin-only callers.
  const supabase = await createSupabaseServerClient();
  const [developments, areas, developers, listings, advisors] =
    await Promise.all([
      supabase.from("developments").select("id", { count: "exact", head: true }),
      supabase.from("areas").select("id", { count: "exact", head: true }),
      supabase.from("developers").select("id", { count: "exact", head: true }),
      // Published and live only — the pages that actually exist at /p/<slug>.
      supabase
        .from("properties")
        .select("id", { count: "exact", head: true })
        .eq("status", "published")
        .is("deleted_at", null),
      // Likewise the profiles that exist at /agents/<slug>: the predicate
      // `staff_public_agents` (0036) publishes on, and `listAgents` reads.
      supabase
        .from("staff")
        .select("user_id", { count: "exact", head: true })
        .eq("role", "agent")
        .eq("status", "active"),
    ]);
  return {
    development: developments.count ?? 0,
    area: areas.count ?? 0,
    developer: developers.count ?? 0,
    property: listings.count ?? 0,
    agent: advisors.count ?? 0,
    section: sections,
    search,
    faq,
  };
}

/**
 * Cover image for an area guide. Stored as `areas.hero_image_id` and resolved
 * to a public URL here, so the page doesn't have to know about storage keys.
 * Returns null when nothing is set — the page then draws its placeholder.
 */
export async function getAreaHeroImage(
  slug: string,
): Promise<{ url: string; alt: string | null } | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = createSupabasePublicClient();
    const { data } = await supabase
      .from("areas")
      .select(
        "hero:hero_image_id(storage_key, alt_text, alt_text_ar, deleted_at)",
      )
      .eq("slug", slug)
      .maybeSingle();
    const hero = (
      data as {
        hero: {
          storage_key: string;
          alt_text: string | null;
          alt_text_ar: string | null;
          deleted_at: string | null;
        } | null;
      } | null
    )?.hero;
    // A trashed asset falls back to the placeholder rather than 404-ing.
    if (!hero || hero.deleted_at) return null;
    // Folded here rather than on the outer row: `localiseRow` walks one level,
    // and the alt text lives inside the join.
    const folded = localiseRow(
      hero as unknown as Record<string, unknown>,
      await currentLocale(),
    );
    return {
      url: mediaPublicUrl(hero.storage_key),
      alt: (folded.alt_text as string | null) ?? null,
    };
  } catch (error) {
    console.error(`[subpages] area hero lookup failed for "${slug}"`, error);
    return null;
  }
}
