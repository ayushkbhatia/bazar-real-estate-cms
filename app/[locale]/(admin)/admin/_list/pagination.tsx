"use client";

/**
 * Page numbers and "per page" under and over an admin list (properties, blog).
 * Client-side so its links carry the ticked rows, which the properties table
 * writes to the address bar without a server render.
 */

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  ALL_PER_PAGE,
  PAGE_SIZES,
  listHref,
  parsePageSize,
  type PageSize,
} from "./page-size";

const BOX =
  "inline-flex items-center justify-center h-8 min-w-8 px-2 rounded text-[12px]";
const IDLE = `${BOX} border border-bz-border bg-bz-bg text-bz-ink-2 hover:border-bz-border-strong`;

export function AdminListPagination({
  page,
  total,
  pageSize,
  label,
}: {
  page: number;
  total: number;
  pageSize: PageSize;
  /** Names the landmark — there is one above the table and one below. */
  label: string;
}) {
  const router = useRouter();
  const search = useSearchParams().toString();
  const [pending, startTransition] = useTransition();

  const size = pageSize === ALL_PER_PAGE ? Math.max(total, 1) : pageSize;
  const last = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(page * size, total);

  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3 flex-wrap">
      <div className="flex items-center gap-3 flex-wrap">
        <label className="inline-flex items-center gap-1.5 text-[11.5px] text-bz-muted">
          Per page
          <select
            value={String(pageSize)}
            disabled={pending}
            onChange={(e) => {
              const per = parsePageSize(e.target.value);
              startTransition(() => router.push(listHref(search, { per })));
            }}
            className="h-8 px-2.5 rounded border border-bz-border bg-bz-bg text-[13px] text-bz-ink outline-none focus:border-bz-accent"
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
            <option value={ALL_PER_PAGE}>All</option>
          </select>
        </label>
        <span className="mono text-[11px] text-bz-muted">
          Showing {from.toLocaleString()}–{to.toLocaleString()} of {total.toLocaleString()}
        </span>
      </div>

      {last > 1 ? (
        <div className="flex items-center gap-1">
          {page > 1 ? (
            <Link href={listHref(search, { page: page - 1 })} className={IDLE} aria-label="Previous page">
              <ChevronLeft size={12} strokeWidth={1.7} />
            </Link>
          ) : null}
          {pageRange(page, last).map((p, i) =>
            p === "ellipsis" ? (
              <span key={`e${i}`} className="inline-flex justify-center w-5 text-[12px] text-bz-muted">
                …
              </span>
            ) : (
              <Link
                key={p}
                href={listHref(search, { page: p })}
                aria-current={p === page ? "page" : undefined}
                className={p === page ? `${BOX} bg-bz-navy text-bz-bg font-medium` : IDLE}
              >
                {p}
              </Link>
            ),
          )}
          {page < last ? (
            <Link href={listHref(search, { page: page + 1 })} className={IDLE} aria-label="Next page">
              <ChevronRight size={12} strokeWidth={1.7} />
            </Link>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}

function pageRange(current: number, last: number): (number | "ellipsis")[] {
  const sorted = [...new Set([1, current - 1, current, current + 1, last])]
    .filter((p) => p >= 1 && p <= last)
    .sort((a, b) => a - b);
  return sorted.flatMap((p, i) =>
    i > 0 && p - sorted[i - 1]! > 1 ? ["ellipsis" as const, p] : [p],
  );
}
