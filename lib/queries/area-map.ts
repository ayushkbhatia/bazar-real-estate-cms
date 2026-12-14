/**
 * Area-map queries — power the interactive area map on the home page and
 * the map band on /areas/[slug].
 *
 * Two reads, both shaped as plain serialisable objects so a Server
 * Component can hand them straight to the lazy client map with zero
 * per-request work (this is what keeps `/` static / ISR):
 *
 *   · listAreaPins(emirate)      → one pin per area (centroid + count + photo)
 *   · listAreaListingDots(opts)  → one lightweight dot per published listing
 *
 * The flyout a pin opens is the area's name over its guide's hero photograph
 * (`areas.hero_image_id`, the image /areas/<slug> leads with), plus the links
 * into the guide and its listings. It used to carry an editorial tag and three
 * seed-guide figures (count, median AED/ft², YoY); the client dropped them
 * from every map in Oct 2026, and the figures were seed values for a handful
 * of areas anyway.
 */

import { createSupabasePublicClient } from "@/lib/supabase/public";
import { isSupabaseConfigured } from "@/lib/env";
import { currentLocale } from "@/lib/i18n/current";
import { localiseRow } from "@/lib/i18n/localise";

// Deep import, not the `@/lib/preferences` barrel: the barrel re-exports
// `provider.tsx`, which is `"use client"`, and dragging a client boundary into
// a server-side query module is how you accidentally bundle React state into
// a data layer.
import { formatArea } from "@/lib/preferences/formatters";
import type { AreaLabels } from "@/lib/preferences/unit-labels";
import { SEED_AREA_GUIDES } from "@/lib/seeds/areas";
import { mediaPublicUrl } from "@/lib/media";

export type LngLat = { lng: number; lat: number };

/** `properties.mode` — the listing bucket a surface is scoped to. */
/** Sale or rent — the two modes a row can hold since 0168. */
export type ListingMode = "buy" | "rent";
export type ListingSegment = "residential" | "commercial";

export type AreaPin = {
  id: string;
  slug: string;
  name: string;
  /** Emirate slug the area belongs to, e.g. "abu-dhabi". */
  emirate: string;
  lng: number;
  lat: number;
  /**
   * Published-listing count — the number shown in the pill, scoped to the
   * `mode` the caller asked for. `0` is a real answer ("this area has no
   * commercial inventory"), and every count surface hides the number rather
   * than printing a zero.
   */
  count: number;
  /**
   * The area guide's hero photograph — the same asset /areas/<slug> opens
   * with — or null when none is set, and the flyout draws its plain dark head.
   */
  imageUrl: string | null;
};

/**
 * One listing on the map. Everything numeric travels raw — the popup is a
 * client component and formats in the visitor's currency and area unit, so a
 * pre-formatted string here would be frozen at AED/ft² forever.
 *
 * These fields round-trip through MapLibre's GeoJSON worker, whose tile
 * encoder does not reliably preserve `null`. Hence `priceAed: 0` as the
 * "price on request" sentinel rather than a nullable number.
 */
export type AreaDot = {
  slug: string;
  reference: string;
  lng: number;
  lat: number;
  /** Raw AED. `0` means the listing publishes no price. */
  priceAed: number;
  title: string;
  /** Beds for the subtitle, or null. */
  beds: number | null;
  /** Built-up area in ft² for the subtitle, or null. */
  builtUpFt2: number | null;
  /**
   * Pre-built subtitle for sources that have no beds/area to render — the
   * off-plan map uses "Developer · Area". Takes precedence over
   * `beds`/`builtUpFt2` when set, and carries no units, so it is safe frozen.
   */
  metaText: string | null;
};

const DEFAULT_EMIRATE = "abu-dhabi";

// Hand-verified centroids for the offline / seed path (Supabase not
// configured). Mirrors 0039_area_geo_centroids.sql — keep in lockstep.
const AREA_CENTROIDS: Record<string, LngLat> = {
  "saadiyat-island": { lng: 54.435, lat: 24.545 },
  "yas-island": { lng: 54.605, lat: 24.488 },
  "al-reem-island": { lng: 54.404, lat: 24.5 },
  "al-maryah": { lng: 54.386, lat: 24.499 },
  adgm: { lng: 54.382, lat: 24.503 },
  "al-raha": { lng: 54.606, lat: 24.452 },
  corniche: { lng: 54.349, lat: 24.476 },
  "khalifa-city": { lng: 54.578, lat: 24.42 },
  "masdar-city": { lng: 54.617, lat: 24.427 },
  kizad: { lng: 54.683, lat: 24.717 },
  mussafah: { lng: 54.494, lat: 24.35 },
  "nurai-island": { lng: 54.47, lat: 24.59 },
};

// ─────────────────────────────────────────────────────────────────────
// Pure helpers — exported for unit tests, no Supabase/network.
// ─────────────────────────────────────────────────────────────────────

/** Read a `{lat,lng}` jsonb blob into a validated LngLat, or null. */
export function parseGeo(geo: unknown): LngLat | null {
  if (!geo || typeof geo !== "object") return null;
  const g = geo as { lat?: unknown; lng?: unknown };
  const lat = typeof g.lat === "number" ? g.lat : Number(g.lat);
  const lng = typeof g.lng === "number" ? g.lng : Number(g.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

/**
 * Mean of a set of points — the fallback centroid for an area that has no
 * seeded `geo` but does have located listings.
 */
export function computeCentroid(points: LngLat[]): LngLat | null {
  if (points.length === 0) return null;
  const sum = points.reduce(
    (acc, p) => ({ lng: acc.lng + p.lng, lat: acc.lat + p.lat }),
    { lng: 0, lat: 0 },
  );
  return { lng: sum.lng / points.length, lat: sum.lat / points.length };
}

/**
 * PostgREST `or` filter for "the areas of this emirate".
 *
 * An area saved with "Sits inside: Nothing — top level" has no emirate, and a
 * strict `parent_id = emirate` read dropped it from every map even though its
 * editor had typed a centroid and its listings were live (Hudayriyat Island,
 * 2026-09). Abu Dhabi is the only emirate with inventory, so a top-level area
 * is read as belonging to it; another emirate gets only its own children.
 */
export function emirateParentFilter(emirateId: string, emirate: string): string {
  return emirate === DEFAULT_EMIRATE
    ? `parent_id.eq.${emirateId},parent_id.is.null`
    : `parent_id.eq.${emirateId}`;
}

/**
 * Every area's CMS centroid, keyed by slug — what an editor typed into
 * Latitude / Longitude on the area's record. Empty when Supabase is absent or
 * the read fails, so callers fall back to their hand-seeded constants.
 */
export async function listAreaCentroids(): Promise<Record<string, LngLat>> {
  if (!isSupabaseConfigured) return {};
  try {
    const sb = createSupabasePublicClient();
    const { data } = await sb
      .from("areas")
      .select("slug, geo")
      .not("geo", "is", null);
    const out: Record<string, LngLat> = {};
    for (const r of data ?? []) {
      const g = parseGeo(r.geo);
      if (g) out[r.slug] = g;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Dot subtitle: "Studio · 640 ft²" / "2 bd · 1,180 ft²".
 *
 * Called from the client popup with the visitor's preferences, which carry the
 * area-unit dictionary for their locale. The default keeps it pure English ft²
 * for callers that have no preference to hand — the map's own server-side
 * prefetch, and the existing specs.
 */
export function dotMeta(
  beds: number | null,
  builtUpFt2: number | null,
  prefs: AreaLabels = { area_unit: "ft2" },
): string {
  const bedsLabel = beds === 0 ? "Studio" : beds != null ? `${beds} bd` : null;
  const sizeLabel =
    builtUpFt2 && builtUpFt2 > 0 ? formatArea(builtUpFt2, prefs) : null;
  return [bedsLabel, sizeLabel].filter(Boolean).join(" · ");
}

type PropertyDotRow = {
  slug: string;
  reference: string;
  geo: unknown;
  price_aed: number | string;
  title: string;
  beds: number | null;
  built_up_ft2: number | null;
};

/** Shape one published-property row into a map dot, or null if unlocated. */
export function shapeDot(row: PropertyDotRow): AreaDot | null {
  const g = parseGeo(row.geo);
  if (!g) return null;
  return {
    slug: row.slug,
    reference: row.reference,
    lng: g.lng,
    lat: g.lat,
    priceAed: Number(row.price_aed) || 0,
    title: row.title,
    beds: row.beds,
    builtUpFt2: row.built_up_ft2,
    metaText: null,
  };
}

export type AreaTally = {
  /** Published listings of any mode, per area — decides whether a pin exists. */
  any: Map<string, number>;
  /** Published listings in the requested mode, per area — the printed number. */
  inMode: Map<string, number>;
  /** Located listings per area, for the centroid fallback. */
  points: Map<string, LngLat[]>;
};

/**
 * Tally the emirate's published listings per area.
 *
 * `any` and `inMode` are deliberately separate: the pin set is "areas with
 * inventory" (browsing geography), the count is "inventory in *this* mode"
 * (an assertion about what the visitor can buy or lease here). With no `mode`
 * the two are identical.
 */
export function tallyAreaListings(
  rows: { area_id: unknown; geo: unknown; mode?: unknown; segment?: unknown }[],
  mode?: ListingMode,
  /**
   * Residential / commercial (0121). Narrows the count the same way `mode`
   * does, and composes with it: /commercial asks for the commercial segment
   * across every transaction mode, because a commercial unit is for sale or to
   * let like any other.
   */
  segment?: ListingSegment,
): AreaTally {
  const tally: AreaTally = {
    any: new Map(),
    inMode: new Map(),
    points: new Map(),
  };
  for (const r of rows) {
    const aid = typeof r.area_id === "string" ? r.area_id : null;
    if (!aid) continue;
    tally.any.set(aid, (tally.any.get(aid) ?? 0) + 1);
    if ((!mode || r.mode === mode) && (!segment || r.segment === segment)) {
      tally.inMode.set(aid, (tally.inMode.get(aid) ?? 0) + 1);
    }
    const pt = parseGeo(r.geo);
    if (pt) tally.points.set(aid, [...(tally.points.get(aid) ?? []), pt]);
  }
  return tally;
}

/**
 * The public URL of an area's `hero:hero_image_id(...)` join, or null. A
 * trashed asset reads as none, the same rule `getAreaHeroImage` applies to
 * the guide itself, so the card and the page never disagree.
 */
export function heroUrl(hero: unknown): string | null {
  if (!hero || typeof hero !== "object") return null;
  const h = hero as { storage_key?: unknown; deleted_at?: unknown };
  if (typeof h.storage_key !== "string" || !h.storage_key || h.deleted_at) {
    return null;
  }
  return mediaPublicUrl(h.storage_key) || null;
}

/**
 * Every area's guide hero photo, keyed by slug, for maps that build their pins
 * from something other than `listAreaPins` (the off-plan map groups projects).
 * Empty when Supabase is absent or the read fails; the cards then draw their
 * plain head.
 */
export async function listAreaHeroImages(): Promise<Record<string, string>> {
  if (!isSupabaseConfigured) return {};
  try {
    const sb = createSupabasePublicClient();
    const { data } = await sb
      .from("areas")
      .select("slug, hero:hero_image_id(storage_key, deleted_at)")
      .not("hero_image_id", "is", null);
    const out: Record<string, string> = {};
    for (const r of data ?? []) {
      const url = heroUrl((r as { hero?: unknown }).hero);
      if (url) out[r.slug] = url;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * The emirate every area sits in, keyed by area slug. Areas with no emirate
 * above them are left out, and callers read those as Abu Dhabi.
 */
export async function listAreaEmirates(): Promise<Record<string, string>> {
  if (!isSupabaseConfigured) return {};
  try {
    const sb = createSupabasePublicClient();
    const { data } = await sb.from("areas").select("id, slug, kind, parent_id");
    const byId = new Map((data ?? []).map((a) => [a.id, a]));
    const out: Record<string, string> = {};
    for (const area of data ?? []) {
      let node: typeof area | undefined = area;
      // Bounded: emirate › area › sub-community › building.
      for (let depth = 0; node && depth < 4; depth++) {
        if (node.kind === "emirate") {
          out[area.slug] = node.slug;
          break;
        }
        node = node.parent_id ? byId.get(node.parent_id) : undefined;
      }
    }
    return out;
  } catch {
    return {};
  }
}

// ─────────────────────────────────────────────────────────────────────
// listAreaPins
// ─────────────────────────────────────────────────────────────────────
/**
 * One pin per area of `emirate`.
 *
 * `opts.mode` scopes the *count* to one listing bucket — `/commercial` must
 * not advertise "Yas Island 14" when all fourteen are off-plan homes. The pin
 * *set* stays "areas with published inventory of any kind": the map is also
 * how a visitor browses the emirate's geography, so a mode with no inventory
 * yet keeps its areas and simply shows no number (see `AreaPin.count`).
 */
export async function listAreaPins(
  emirate: string = DEFAULT_EMIRATE,
  opts: { mode?: ListingMode; segment?: ListingSegment } = {},
): Promise<AreaPin[]> {
  const { mode, segment } = opts;
  if (!isSupabaseConfigured) return seedAreaPins(emirate, mode);
  try {
    const sb = createSupabasePublicClient();

    // Resolve the emirate row. No row (e.g. Dubai not seeded yet) → no
    // pins; the emirate toggle then shows a "coming soon" empty state.
    const { data: em } = await sb
      .from("areas")
      .select("id")
      .eq("kind", "emirate")
      .eq("slug", emirate)
      .maybeSingle();
    if (!em)
      return emirate === DEFAULT_EMIRATE ? seedAreaPins(emirate, mode) : [];

    const { data: areas } = await sb
      .from("areas")
      .select(
        "id, slug, name, name_ar, geo, hero:hero_image_id(storage_key, deleted_at)",
      )
      .eq("kind", "area")
      .or(emirateParentFilter(em.id, emirate))
      .order("name", { ascending: true });
    if (!areas || areas.length === 0) {
      return emirate === DEFAULT_EMIRATE ? seedAreaPins(emirate, mode) : [];
    }

    // One roundtrip for every published listing in the emirate; we both
    // count them per area and keep their points for a centroid fallback.
    const ids = areas.map((a) => a.id);
    const { data: props } = await sb
      .from("properties")
      .select("area_id, geo, mode, segment")
      .eq("status", "published")
      .in("area_id", ids);

    // Pin labels are display; `slug` stays as authored — it keys
    // AREA_CENTROIDS, and folding it would silently drop every pin's
    // centroid on /ar.
    const pinLocale = await currentLocale();
    const tally = tallyAreaListings(props ?? [], mode, segment);

    const pins: AreaPin[] = [];
    for (const a of areas) {
      const count = tally.inMode.get(a.id) ?? 0;
      // A pin advertises live inventory — skip areas with none at all.
      if ((tally.any.get(a.id) ?? 0) === 0) continue;
      const centroid =
        parseGeo(a.geo) ??
        AREA_CENTROIDS[a.slug] ??
        computeCentroid(tally.points.get(a.id) ?? []);
      if (!centroid) continue; // nowhere to place it
      pins.push({
        id: a.id,
        slug: a.slug,
        name: (
          localiseRow(a as unknown as Record<string, unknown>, pinLocale) as {
            name: string;
          }
        ).name,
        emirate,
        lng: centroid.lng,
        lat: centroid.lat,
        count,
        imageUrl: heroUrl((a as { hero?: unknown }).hero),
      });
    }
    return pins;
  } catch {
    return seedAreaPins(emirate, mode);
  }
}

// ─────────────────────────────────────────────────────────────────────
// listAreaListingDots
// ─────────────────────────────────────────────────────────────────────
export async function listAreaListingDots(
  opts: {
    emirate?: string;
    areaSlug?: string;
    /** Scope dots to one listing mode (e.g. "rent" for the /rent map). */
    mode?: ListingMode;
    /** Scope dots to one segment (e.g. "commercial" for /commercial). */
    segment?: ListingSegment;
  } = {},
): Promise<AreaDot[]> {
  const { emirate = DEFAULT_EMIRATE, areaSlug, mode, segment } = opts;
  if (!isSupabaseConfigured) return [];
  try {
    const sb = createSupabasePublicClient();

    // Scope to one area (detail page) or every area in the emirate (home).
    let areaIds: string[];
    if (areaSlug) {
      const { data: a } = await sb
        .from("areas")
        .select("id")
        .eq("slug", areaSlug)
        .maybeSingle();
      if (!a) return [];
      areaIds = [a.id];
    } else {
      const { data: em } = await sb
        .from("areas")
        .select("id")
        .eq("kind", "emirate")
        .eq("slug", emirate)
        .maybeSingle();
      if (!em) return [];
      const { data: areas } = await sb
        .from("areas")
        .select("id")
        .eq("kind", "area")
        .or(emirateParentFilter(em.id, emirate));
      areaIds = (areas ?? []).map((a) => a.id);
      if (areaIds.length === 0) return [];
    }

    let query = sb
      .from("properties")
      .select("slug, reference, geo, price_aed, title, beds, built_up_ft2")
      .eq("status", "published")
      .in("area_id", areaIds)
      .not("geo", "is", null);
    if (mode) query = query.eq("mode", mode);
    if (segment) query = query.eq("segment", segment);
    const { data: props } = await query;

    const dots: AreaDot[] = [];
    for (const p of props ?? []) {
      const dot = shapeDot(p as PropertyDotRow);
      if (dot) dots.push(dot);
    }
    return dots;
  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────
// Seed fallback (Supabase unconfigured — local dev with no creds)
// ─────────────────────────────────────────────────────────────────────
function seedAreaPins(emirate: string, mode?: ListingMode): AreaPin[] {
  if (emirate !== DEFAULT_EMIRATE) return [];
  const pins: AreaPin[] = [];
  let i = 0;
  for (const [slug, centroid] of Object.entries(AREA_CENTROIDS)) {
    const seed = SEED_AREA_GUIDES.find((s) => s.slug === slug);
    if (!seed) continue;
    pins.push({
      id: `seed:${slug}`,
      slug,
      name: seed.name,
      emirate,
      lng: centroid.lng,
      lat: centroid.lat,
      // Deterministic non-zero count so the offline map isn't blank. A
      // mode-scoped caller gets 0 instead: the seeds carry no mode, so any
      // number here would be the same misrepresentation we just removed.
      count: mode ? 0 : 4 + ((i * 7) % 17),
      imageUrl: null,
    });
    i += 1;
  }
  return pins;
}
