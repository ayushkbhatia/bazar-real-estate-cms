import Link from "next/link";
import { Plus } from "lucide-react";
import { CmsShell } from "@/components/brand/cms-shell";
import { LiveDot } from "@/lib/realtime/live-dot";
import { Button } from "@/components/ui/button";
import {
  countAdminPropertiesByStatus,
  listAllPropertiesForAdmin,
} from "@/lib/queries/properties";
import { listActiveAgents } from "@/lib/queries/staff-agents";
import { PropertiesTable } from "./_table";
import { BulkToolbar } from "./_toolbar";
import { StatusTabs } from "./_status-tabs";
import { PropertyTypeFilter } from "./_filter-dropdowns";
import { propertyTypeLabel } from "./_type-label";
import { AdminPropertiesPagination } from "./_pagination";
import {
  ALL_PER_PAGE,
  listHref,
  parsePage,
  parsePageSize,
  type PageSize,
} from "./_page-size";
import { redirect } from "next/navigation";
import { PROPERTY_TYPES } from "@/lib/schemas/property";
import type { Database } from "@/db/types";

export const dynamic = "force-dynamic"; // auth-aware fetch

type Status = Database["public"]["Enums"]["property_status"];
type PropertyType = Database["public"]["Enums"]["property_type"];
const VALID_STATUSES: readonly (Status | "all")[] = [
  "all",
  "draft",
  "in_review",
  "published",
  "off_market",
  "archived",
];

export default async function AdminPropertiesPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    type?: string;
    page?: string;
    per?: string;
    selected?: string;
  }>;
}) {
  const params = await searchParams;
  // An unknown `?type=` reads as "all types" rather than an empty grid.
  const type = (PROPERTY_TYPES as readonly string[]).includes(params.type ?? "")
    ? (params.type as PropertyType)
    : undefined;
  const status = VALID_STATUSES.includes(
    (params.status ?? "all") as Status | "all",
  )
    ? ((params.status ?? "all") as Status | "all")
    : "all";

  const per = parsePageSize(params.per);
  const page = per === ALL_PER_PAGE ? 1 : parsePage(params.page);

  const [{ rows, total }, agents, counts] = await Promise.all([
    listPage({
      per,
      page,
      status: status === "all" ? undefined : status,
      type,
    }),
    listActiveAgents(),
    countAdminPropertiesByStatus({ type }),
  ]);

  // A page past the end (rows archived since the link was made) has nothing
  // to show and no total to page back with.
  if (page > 1 && rows.length === 0) {
    redirect(
      `/admin/properties${listHref(new URLSearchParams(params).toString(), { page: 1 })}`,
    );
  }

  return (
    <CmsShell
      title="Properties"
      breadcrumbs="Catalogue"
      primary={
        <Button asChild>
          <Link href="/admin/properties/new">
            <Plus size={14} strokeWidth={1.8} />
            New property
          </Link>
        </Button>
      }
      secondary={
        <Link
          href="/admin/properties/salesforce"
          className="text-[12.5px] text-bz-muted hover:text-bz-ink"
        >
          From Salesforce
        </Link>
      }
      live={
        <LiveDot
          channel="public:properties:list"
          table="properties"
          event="UPDATE"
        />
      }
    >
      <div className="flex flex-col gap-6">
        <StatusTabs
          active={status}
          counts={counts}
          type={type}
          per={params.per ? String(per) : undefined}
        />
        <BulkToolbar
          rows={rows.map((r) => ({ id: r.id, reference: r.reference }))}
          agents={agents.map((a) => ({
            user_id: a.user_id,
            display_name: a.display_name,
            title: a.title,
          }))}
        />
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4 flex-wrap">
            <PropertyTypeFilter />
            <div className="text-[13px] text-bz-muted">
              {total} {total === 1 ? "property" : "properties"}
              {type ? ` · ${propertyTypeLabel(type).toLowerCase()}` : null}
            </div>
          </div>
          <div className="text-[12px] text-bz-muted">
            Click a row to open the editor.
          </div>
        </div>

        <AdminPropertiesPagination
          page={page}
          total={total}
          pageSize={per}
          label="Properties pages, above the table"
        />

        <PropertiesTable rows={rows} />

        <AdminPropertiesPagination
          page={page}
          total={total}
          pageSize={per}
          label="Properties pages, below the table"
        />
      </div>
    </CmsShell>
  );
}

/** The database returns at most this many rows per request (PostgREST). */
const FETCH_CHUNK = 1000;

/** One page of the grid, or every row in as many requests as that takes. */
async function listPage(opts: {
  per: PageSize;
  page: number;
  status?: Status;
  type?: PropertyType;
}): ReturnType<typeof listAllPropertiesForAdmin> {
  const { per, page, status, type } = opts;
  if (per !== ALL_PER_PAGE) {
    return listAllPropertiesForAdmin({
      limit: per,
      offset: (page - 1) * per,
      status,
      type,
    });
  }
  const rows: Awaited<ReturnType<typeof listAllPropertiesForAdmin>>["rows"] = [];
  for (;;) {
    const next = await listAllPropertiesForAdmin({
      limit: FETCH_CHUNK,
      offset: rows.length,
      status,
      type,
    });
    rows.push(...next.rows);
    if (next.rows.length === 0 || rows.length >= next.total) {
      return { rows, total: next.total };
    }
  }
}
