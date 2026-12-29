import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { currentLocale } from "@/lib/i18n/current";
import { type Locale } from "@/lib/i18n/locales";
import { localiseDeep } from "@/lib/i18n/localise";
import { formatCategoryLabel } from "@/lib/schemas/article";
import { getArticleCategoryLabels } from "@/lib/queries/article-categories";
import type { Database } from "@/db/types";
import { readFailed } from "@/lib/queries/read-failure";

/**
 * A category slug. Categories are a runtime-editable taxonomy (migration 0055c),
 * so this is an open `string` rather than a fixed enum. Use `category_label`
 * for display and `getArticleCategoryLabels()` to resolve arbitrary slugs.
 */
export type ArticleCategory = string;
export type ArticleStatus = Database["public"]["Enums"]["article_status"];

export type ArticleListRow = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  category: ArticleCategory;
  /** Resolved display label for `category` (DB label, else title-cased slug). */
  category_label: string;
  status: ArticleStatus;
  read_minutes: number | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  author: {
    display_name: string;
    title: string | null;
    slug: string;
  } | null;
  hero: {
    storage_key: string;
    filename: string;
    alt_text: string | null;
  } | null;
};

export type ArticleDetail = ArticleListRow & {
  body_html: string;
  seo: Record<string, unknown> | null;
};

/* The `_ar` twins ride along in both selects. They are folded away by
 * `localiseDeep` before anything downstream sees them, so no renderer and no
 * admin screen learns that Arabic exists — but they have to be SELECTED, or
 * there is nothing to fold. */
const LIST_FIELDS =
  "id, slug, title, title_ar, excerpt, excerpt_ar, category, status, read_minutes, published_at, created_at, updated_at, staff:author_id(display_name, title, slug), media:hero_image_id(storage_key, filename, alt_text, alt_text_ar)";

const DETAIL_FIELDS =
  "id, slug, title, title_ar, excerpt, excerpt_ar, category, status, read_minutes, body_html, body_html_ar, seo, published_at, created_at, updated_at, staff:author_id(display_name, title, slug), media:hero_image_id(storage_key, filename, alt_text, alt_text_ar)";

type RawJoin = {
  staff: {
    display_name: string;
    title: string | null;
    slug: string;
  } | null;
  media: {
    storage_key: string;
    filename: string;
    alt_text: string | null;
  } | null;
};

function reshape<T extends RawJoin>(
  row: T,
): Omit<T, "staff" | "media"> & {
  author: ArticleListRow["author"];
  hero: ArticleListRow["hero"];
} {
  const { staff, media, ...rest } = row;
  return { ...rest, author: staff ?? null, hero: media ?? null };
}

/**
 * Resolve `category_label` for each row from the (cached) category label map.
 * One tiny lookup per render regardless of how many article queries run.
 */
async function attachLabels<T extends ArticleListRow>(
  rows: T[],
  locale?: Locale,
): Promise<T[]> {
  const labels = await getArticleCategoryLabels(locale);
  return rows.map((r) => ({
    ...r,
    category_label: formatCategoryLabel(r.category, labels),
  }));
}

/**
 * Supabase's `max_rows` (1,000) silently truncates a select, so an unlimited
 * read walks the table a page at a time instead of asking for everything once.
 */
const ARTICLE_PAGE = 1000;

/**
 * Public-facing list — published articles, newest first.
 *
 * `limit` is for surfaces that show a fixed handful (the home teaser). Omit it
 * and every matching article comes back: the /insights index and its
 * category and author archives list the whole archive, however long it grows.
 */
export async function listPublishedArticles(opts: {
  category?: ArticleCategory;
  authorId?: string;
  limit?: number;
  offset?: number;
}): Promise<{ rows: ArticleListRow[]; total: number }> {
  if (!isSupabaseConfigured) return { rows: [], total: 0 };
  const supabase = createSupabasePublicClient();
  const start = opts.offset ?? 0;
  const pageOf = (from: number, to: number) => {
    let query = supabase
      .from("articles")
      .select(LIST_FIELDS, { count: "exact" })
      .eq("status", "published")
      .is("deleted_at", null);
    if (opts.category) query = query.eq("category", opts.category);
    if (opts.authorId) query = query.eq("author_id", opts.authorId);
    // `id` breaks ties between articles published in the same instant, so a
    // paged read neither repeats nor skips one at a page boundary.
    return query
      .order("published_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to);
  };

  const data: unknown[] = [];
  let total = 0;
  for (let from = start; ; from += ARTICLE_PAGE) {
    const want =
      opts.limit === undefined
        ? ARTICLE_PAGE
        : Math.min(ARTICLE_PAGE, start + opts.limit - from);
    if (want <= 0) break;
    const { data: page, error, count } = await pageOf(from, from + want - 1);
    if (error) {
      console.error("[listPublishedArticles]", error);
      return { rows: [], total: 0 };
    }
    total = count ?? 0;
    data.push(...(page ?? []));
    if ((page ?? []).length < want) break;
  }

  const articleLocale = await currentLocale();
  const rows = await attachLabels(
    data.map((r) =>
      // Folded on the raw row, before reshape builds explicit literals and
      // drops the twins — the mistake made once already in the megamenu.
      reshape(localiseDeep(r, articleLocale) as unknown as RawJoin),
    ) as unknown as ArticleListRow[],
  );
  return { rows, total };
}

/**
 * Resolve a staff slug → { id, display_name, title } for the author-archive page.
 * Returns null when no staff row matches.
 */
export async function getStaffByPublicSlug(slug: string): Promise<{
  id: string;
  display_name: string;
  title: string | null;
  bio: string | null;
} | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = createSupabasePublicClient();
  const { data, error } = await supabase
    .from("staff")
    .select("user_id, display_name, title, bio")
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();
  // `/insights/author/[slug]` falls back to a seed author, so a failure here
  // only 404s an author who has no seed — still a lie, so still a throw.
  if (error) readFailed("getStaffByPublicSlug", error);
  if (!data) return null;
  return {
    id: data.user_id,
    display_name: data.display_name,
    title: data.title,
    bio: data.bio ?? null,
  };
}

/** Counts per category (for the category chip bar). */
export async function countArticlesByCategory(): Promise<{
  total: number;
  byCategory: Record<ArticleCategory, number>;
}> {
  if (!isSupabaseConfigured) {
    return { total: 0, byCategory: {} as Record<ArticleCategory, number> };
  }
  const supabase = createSupabasePublicClient();
  const { data, error } = await supabase
    .from("articles")
    .select("category")
    .eq("status", "published")
    .is("deleted_at", null);
  if (error || !data) {
    return { total: 0, byCategory: {} as Record<ArticleCategory, number> };
  }
  const byCategory = data.reduce<Record<string, number>>((acc, row) => {
    acc[row.category] = (acc[row.category] ?? 0) + 1;
    return acc;
  }, {});
  return {
    total: data.length,
    byCategory: byCategory as Record<ArticleCategory, number>,
  };
}

/** Public-facing single article. Only published, not soft-deleted. */
export async function getPublishedArticleBySlug(
  slug: string,
  /** Overridable; defaults to the locale of the request. */
  locale?: Locale,
): Promise<ArticleDetail | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = createSupabasePublicClient();
  const { data, error } = await supabase
    .from("articles")
    .select(DETAIL_FIELDS)
    .eq("slug", slug)
    .eq("status", "published")
    .is("deleted_at", null)
    .maybeSingle();
  // Throw, never `return null`: the caller turns null into `notFound()`, and
  // an ISR-cached 404 is the wrong answer to "the database did not reply".
  // See lib/queries/read-failure.ts.
  if (error) readFailed("getPublishedArticleBySlug", error);
  if (!data) return null;
  const [row] = await attachLabels(
    [
      reshape(
        localiseDeep(
          data,
          locale ?? (await currentLocale()),
        ) as unknown as RawJoin,
      ) as unknown as ArticleDetail,
    ],
    locale,
  );
  return row;
}

/** Find up to N other published articles, prefer same category, exclude self. */
export async function getRelatedArticles(
  excludeId: string,
  category: ArticleCategory,
  limit = 3,
): Promise<ArticleListRow[]> {
  if (!isSupabaseConfigured) return [];
  const supabase = createSupabasePublicClient();
  const { data, error } = await supabase
    .from("articles")
    .select(LIST_FIELDS)
    .eq("status", "published")
    .is("deleted_at", null)
    .neq("id", excludeId)
    .order("published_at", { ascending: false })
    .limit(limit + 4); // over-fetch so we can prefer same category
  if (error || !data) return [];
  const articleLocale = await currentLocale();
  const all = await attachLabels(
    data.map((r) =>
      // Folded on the raw row, before reshape builds explicit literals and
      // drops the twins — the mistake made once already in the megamenu.
      reshape(localiseDeep(r, articleLocale) as unknown as RawJoin),
    ) as unknown as ArticleListRow[],
  );
  const same = all.filter((a) => a.category === category);
  const others = all.filter((a) => a.category !== category);
  return [...same, ...others].slice(0, limit);
}

/**
 * Admin (auth-aware): every article regardless of status.
 *
 * `trashed` flips the soft-delete filter, which is what the Trash view on
 * /admin/blog reads — trashed posts are excluded everywhere else.
 */
export async function listAllArticlesForAdmin(opts: {
  limit?: number;
  offset?: number;
  trashed?: boolean;
}): Promise<{ rows: ArticleListRow[]; total: number }> {
  if (!isSupabaseConfigured) return { rows: [], total: 0 };
  const supabase = await createSupabaseServerClient();
  const base = supabase
    .from("articles")
    .select(LIST_FIELDS, { count: "exact" });
  const { data, error, count } = await (
    opts.trashed
      ? base.not("deleted_at", "is", null)
      : base.is("deleted_at", null)
  )
    .order("updated_at", { ascending: false })
    // `id` breaks ties: articles imported or edited together share a
    // timestamp, and paging would otherwise repeat some and skip others.
    .order("id", { ascending: true })
    .range(opts.offset ?? 0, (opts.offset ?? 0) + (opts.limit ?? 100) - 1);
  if (error) {
    console.error("[listAllArticlesForAdmin]", error);
    return { rows: [], total: 0 };
  }
  const rows = await attachLabels(
    (data ?? []).map((r) =>
      reshape(r as unknown as RawJoin),
    ) as unknown as ArticleListRow[],
  );
  return { rows, total: count ?? 0 };
}

/** Slug for the public article URL. */
export function articleUrl(article: { slug: string }): string {
  return `/insights/${article.slug}`;
}
