import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A failed read must not be published as a shorter sitemap. The answer is
 * cached for an hour, so one blip would withdraw every listing and article
 * from it; throwing makes Next keep serving the last good copy.
 */
const failing = vi.hoisted(() => ({ table: "" }));

vi.mock("@/lib/env", () => ({ isSupabaseConfigured: true, env: {} }));
vi.mock("@/lib/queries/areas-guide", () => ({
  listAreasWithCounts: async () => [],
}));
vi.mock("@/lib/queries/developers-extras", () => ({
  listDevelopers: async () => [],
}));
vi.mock("@/lib/queries/agents", () => ({ listAgents: async () => [] }));
vi.mock("@/lib/queries/pages", () => ({
  listPublishedPageSlugs: async () => [],
}));
vi.mock("@/lib/queries/article-categories", () => ({
  listArticleCategories: async () => [],
}));
vi.mock("@/lib/supabase/public", () => ({
  createSupabasePublicClient: () => ({
    from: (table: string) => {
      const result =
        table === failing.table
          ? { data: null, error: { message: "timed out" } }
          : {
              data:
                table === "articles"
                  ? [{ slug: "a-post", updated_at: null }]
                  : [],
              error: null,
            };
      const query = {
        select: () => query,
        eq: () => query,
        is: () => query,
        not: () => query,
        limit: async () => result,
      };
      return query;
    },
  }),
}));

import sitemap from "./sitemap";

beforeEach(() => {
  failing.table = "";
});

describe("sitemap reads", () => {
  it("lists a published article in both languages", async () => {
    const paths = (await sitemap()).map((e) => new URL(e.url).pathname);
    expect(paths).toContain("/insights/a-post");
    expect(paths).toContain("/ar/insights/a-post");
  });

  it.each(["properties", "developments", "articles", "landing_pages"])(
    "throws when %s cannot be read",
    async (table) => {
      failing.table = table;
      await expect(sitemap()).rejects.toThrow("timed out");
    },
  );
});
