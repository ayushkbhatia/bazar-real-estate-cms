/** How many listings the admin properties table shows at once (`?per=`). */

export const PAGE_SIZES = [25, 50, 100, 200] as const;
export const DEFAULT_PAGE_SIZE = 100;
/** `?per=all`: every listing on one page. */
export const ALL_PER_PAGE = "all";

export type PageSize = number | typeof ALL_PER_PAGE;

export function parsePageSize(raw: string | undefined): PageSize {
  if (raw === ALL_PER_PAGE) return ALL_PER_PAGE;
  const n = Number(raw);
  return (PAGE_SIZES as readonly number[]).includes(n) ? n : DEFAULT_PAGE_SIZE;
}

export function parsePage(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : 1;
}

/**
 * The current address with its page and page size changed. Everything else —
 * the status tab, the type filter, the rows already ticked — stays.
 */
export function listHref(
  search: string,
  change: { page?: number; per?: PageSize },
): string {
  const params = new URLSearchParams(search);
  if (change.per !== undefined) {
    if (change.per === DEFAULT_PAGE_SIZE) params.delete("per");
    else params.set("per", String(change.per));
  }
  const page = change.page ?? 1;
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  const query = params.toString();
  return query ? `?${query}` : "?";
}
