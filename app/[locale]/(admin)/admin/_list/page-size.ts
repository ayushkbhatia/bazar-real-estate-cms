/** How many rows an admin list shows at once (`?per=`), and which page (`?page=`). */

export const PAGE_SIZES = [25, 50, 100, 200] as const;
export const DEFAULT_PAGE_SIZE = 100;
/** `?per=all`: every row on one page. */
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
 * a status tab, a filter, the rows already ticked — stays.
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

/** The database returns at most this many rows per request (PostgREST). */
const FETCH_CHUNK = 1000;

/** One page of a list, or every row in as many requests as that takes. */
export async function fetchListPage<Row>(
  { per, page }: { per: PageSize; page: number },
  read: (range: {
    limit: number;
    offset: number;
  }) => Promise<{ rows: Row[]; total: number }>,
): Promise<{ rows: Row[]; total: number }> {
  if (per !== ALL_PER_PAGE) {
    return read({ limit: per, offset: (page - 1) * per });
  }
  const rows: Row[] = [];
  for (;;) {
    const next = await read({ limit: FETCH_CHUNK, offset: rows.length });
    rows.push(...next.rows);
    if (next.rows.length === 0 || rows.length >= next.total) {
      return { rows, total: next.total };
    }
  }
}
