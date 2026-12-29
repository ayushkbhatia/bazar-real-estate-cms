import { isStaticMetadataFile } from "next/dist/lib/metadata/is-metadata-route";
import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";
import { SITEMAP_BUILD_PATH } from "@/lib/sitemap-path";
import sitemap, { generateSitemaps } from "./sitemap";

/**
 * The Arabic tree is advertised alongside the English one.
 *
 * Until the Arabic launch the sitemap listed no `/ar` URL at all, by design.
 * Now every English entry must have its Arabic twin, and both must name each
 * other through hreflang — otherwise Google sees two URLs with the same layout
 * and no statement that they are translations.
 */
describe("sitemap", () => {
  it("lists every URL in both locales, each with hreflang alternates", async () => {
    const entries = await sitemap();
    const urls = new Set(entries.map((e) => new URL(e.url).pathname));

    const english = [...urls].filter(
      (p) => p !== "/ar" && !p.startsWith("/ar/"),
    );
    expect(english.length).toBeGreaterThan(50);
    for (const p of english) {
      const twin = p === "/" ? "/ar" : `/ar${p}`;
      expect(urls.has(twin), `${p} has no Arabic twin`).toBe(true);
    }

    for (const entry of entries) {
      const languages = entry.alternates?.languages ?? {};
      expect(Object.values(languages)).toContain(entry.url);
      expect(Object.keys(languages).sort()).toEqual(["ar-AE", "en-AE"]);
    }
  });
});

/**
 * `/sitemap.xml` has to refresh between deploys. Next's Vercel adapter uploads
 * any path its matcher calls a static metadata file as a plain file, and the
 * hourly `revalidate` is lost. See lib/sitemap-path.ts.
 */
describe("where the sitemap is built", () => {
  it("is a path the adapter does not freeze into a static file", () => {
    expect(isStaticMetadataFile("/sitemap.xml")).toBe(true);
    expect(isStaticMetadataFile(SITEMAP_BUILD_PATH)).toBe(false);
  });

  it("is the one path generateSitemaps emits", () => {
    expect(generateSitemaps().map(({ id }) => `/sitemap/${id}.xml`)).toEqual([
      SITEMAP_BUILD_PATH,
    ]);
  });

  it("answers /sitemap.xml, the address crawlers are given", async () => {
    const rewrites = await nextConfig.rewrites?.();
    expect(rewrites).toContainEqual({
      source: "/sitemap.xml",
      destination: SITEMAP_BUILD_PATH,
    });
  });
});
