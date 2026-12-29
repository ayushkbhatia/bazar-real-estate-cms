/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";
import nextConfig from "@/next.config";
import sitemap from "@/app/sitemap";
import { GET as llms } from "@/app/llms.txt/route";
import { ARCHIVED_GUIDES, isArchivedGuidePath } from "./archived-guides";
import { LISTED_PAGE_FAQS } from "./master-pages/page-faqs";

// The fixed routes are what is under test, so never read the database: CI has
// real credentials set.
vi.mock("@/lib/env", () => ({ isSupabaseConfigured: false, env: {} }));

const slugs = Object.keys(ARCHIVED_GUIDES);

describe("archived guides", () => {
  it("redirect permanently in both languages", async () => {
    const rules = await nextConfig.redirects!();
    for (const [slug, destination] of Object.entries(ARCHIVED_GUIDES)) {
      for (const prefix of ["", "/ar"]) {
        const rule = rules.find((r) => r.source === `${prefix}/guides/${slug}`);
        expect(rule, `${prefix}/guides/${slug}`).toMatchObject({
          destination: `${prefix}${destination}`,
          permanent: true,
        });
      }
    }
  });

  it("never redirect to another archived guide", () => {
    for (const destination of Object.values(ARCHIVED_GUIDES)) {
      expect(isArchivedGuidePath(destination)).toBe(false);
    }
  });

  it("are not advertised in the sitemap, llms.txt or the FAQ list", async () => {
    const urls = (await sitemap()).map((e) => new URL(e.url).pathname);
    const text = await (await llms()).text();
    for (const slug of slugs) {
      expect(urls).not.toContain(`/guides/${slug}`);
      expect(urls).not.toContain(`/ar/guides/${slug}`);
      expect(text).not.toContain(`/guides/${slug})`);
      expect(LISTED_PAGE_FAQS.map((f) => f.key)).not.toContain(`guide-${slug}`);
    }
    expect(urls).toContain("/guides/golden-visa");
    expect(text).toContain("/guides/golden-visa)");
  });
});
