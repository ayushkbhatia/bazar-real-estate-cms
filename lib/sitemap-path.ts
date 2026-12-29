/**
 * Where the sitemap is built, as opposed to where it is read.
 *
 * Crawlers ask for `/sitemap.xml`, and a rewrite in `next.config.ts` answers
 * from here. The two differ because of a bug in Next's deployment adapter
 * (present in 16.2 to 16.4, fixed in 16.5): any prerendered route whose path
 * ends in `/sitemap.xml` is uploaded to Vercel as a plain static file, whatever
 * its `revalidate` says. The hourly refresh never ran and
 * `revalidatePath("/sitemap.xml")` did nothing, so an article unpublished on
 * 29 Dec 2026 was still advertised by a copy made eight days earlier.
 *
 * `next start` does not reproduce it: only a Vercel deployment goes through the
 * adapter. `app/sitemap.test.ts` asks Next's own matcher about this path.
 *
 * On Next 16.5 or later this can go: drop `generateSitemaps` from
 * `app/sitemap.ts`, the rewrite, and this file.
 */
export const SITEMAP_ID = "all";
export const SITEMAP_BUILD_PATH = `/sitemap/${SITEMAP_ID}.xml`;
