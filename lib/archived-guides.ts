/**
 * Guides taken off the site, and where each old address now leads.
 *
 * The guides are code pages with no published/draft status, so this list is
 * the switch. A guide on it:
 *
 *   - redirects permanently, in English and Arabic (`next.config.ts`);
 *   - is dropped from the /guides index, /sitemap.xml, /llms.txt and the
 *     page-FAQ list in Pages & blocks.
 *
 * Its page, wording and saved FAQ are kept. To bring a guide back, remove its
 * line and deploy.
 *
 * Each destination covers the same subject: the article of the same name, or
 * for the two hub pages the matching article category. The four articles are
 * CMS records, so if one is unpublished, point its line somewhere else.
 */
export const ARCHIVED_GUIDES: Record<string, string> = {
  "for-tenants": "/insights/category/tenant-guides",
  "for-landlords": "/insights/category/landlord-guides",
  "how-to-rent-out":
    "/insights/abu-dhabi-landlord-guide-how-to-rent-out-your-property",
  "property-management": "/insights/abu-dhabi-landlord-guide-property-management",
  "tenant-move-in": "/insights/abu-dhabi-tenant-move-in-guide",
  "rental-process":
    "/insights/abu-dhabi-rental-process-step-by-step-guide-for-tenants",
};

export function isGuideArchived(slug: string): boolean {
  return Object.hasOwn(ARCHIVED_GUIDES, slug);
}

/** The same question for a path: `/guides/<slug>`. */
export function isArchivedGuidePath(path: string): boolean {
  return path.startsWith("/guides/") && isGuideArchived(path.slice(8));
}

/** For `redirects()`. Unprefixed: `withLocaleRedirects` adds the /ar twins. */
export const ARCHIVED_GUIDE_REDIRECTS = Object.entries(ARCHIVED_GUIDES).map(
  ([slug, destination]) => ({
    source: `/guides/${slug}`,
    destination,
    permanent: true,
  }),
);
