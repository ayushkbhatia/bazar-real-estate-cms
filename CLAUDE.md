# bazar-real-estate-cms

A luxury real-estate marketplace **and** full operations CMS for [bazar.ae](https://bazar.ae) — a boutique advisory firm in Abu Dhabi.

## Read first

- **[docs/PROJECT_UNDERSTANDING.md](docs/PROJECT_UNDERSTANDING.md)** — what we're building, who Bazar is, IA, data model, compliance, roadmap. Required reading for any new contributor (human or AI).
- **[docs/FOLLOWUPS.md](docs/FOLLOWUPS.md)** — cross-session backlog of small "noticed during a PR, not worth bloating it" items. Pick from here when you have a slot; add to it when you finish a PR and spot something.
- **[docs/decisions/ADR-0008](docs/decisions/ADR-0008-machine-generated-arabic-first-draft.md)** — curated Arabic is a gated machine FIRST DRAFT the client edits, not hand-authored. Amends ADR-0007 §4; read it before assuming a surface needs writing by hand.
- **[docs/I18N.md](docs/I18N.md)** — Arabic + RTL: what you must do when you add a new page, component, section, block, form field or public column. Read before adding any of those.
- **[AGENTS.md](AGENTS.md)** — Next.js 16 has breaking changes from earlier versions; consult `node_modules/next/dist/docs/` when in doubt.
- **[docs/decisions/](docs/decisions/)** — Architecture Decision Records. Read these before assuming the spec is current; we deliberately diverged from the original brief in four places (FTS+Meilisearch, MapLibre+Mapbox, Vercel cron, Postgres+Mailchimp).
- **Design handoff** (not in repo): `/Users/ayushkbhatia/Downloads/design_handoff_bazar_website_cms/` — 13 docs + 15 JSX screen mockups + tokens. The source of truth for screens, copy, and entity shapes.

## Mortgage module

Mortgage requests: the public Fast Pre-Approval / Mortgage Consultancy flow and the mortgage team's CMS. Built in phases behind the `mortgage_requests` flag.

- Spec: [docs/mortgage/SPEC.md](docs/mortgage/SPEC.md) · Plan: [PLAN.md](docs/mortgage/PLAN.md) · Where things go in this repo: [IMPLEMENTATION.md](docs/mortgage/IMPLEMENTATION.md) (has the final say over the handoffs' suggested paths) · Open questions: [DECISIONS.md](docs/mortgage/DECISIONS.md) · Log: [PROGRESS.md](docs/mortgage/PROGRESS.md)
- Designs: `docs/mortgage/frontend/` (W1–W8) and `docs/mortgage/cms/` (C1–C6). Each screen folder has a README (the build plan), a 2× PNG, `strings.en.json` and `reference/` (run `npx serve reference` to view it). They are references. Rebuild them with this repo's components and tokens; don't copy the JSX. The PNGs use the old moss accent; use the live tokens.
- Copy in the designs is final. Use it verbatim, from `strings.en.json`.
- Status changes only through the transition function (`mortgage_transition()`, from migration 0139 and last redefined in 0158, mirrored in `lib/mortgage-requests/state.ts`). Never write status directly; a trigger rejects it. Signed-in staff can't call it either (0152): a new staff action gets its own SQL function, which calls it as its owner.
- The team's CMS is `/admin/mortgages` (C1 queue, Open / Closed tabs and a Stage filter, newest first or by promise due, as a list or a board whose drops run the request's own actions — `lib/mortgage-requests/board.ts`; list, board and file page re-read live on any request change via Realtime (0161), polling as fallback; C2/C6 file, C3/C4 viewer, settings for the Head). The stages themselves are kept in Pages & blocks → Mortgage stages (`/admin/pages/mortgage-stages`), by staff with role admin, editor or marketing or the Head of mortgages (`mortgage_can_edit_stages()`). Every action is a SQL function (0143, 0145, 0147, 0156, 0158) called through the adviser's own session, so the database decides who may act: an adviser on what they own, the Head on anything, an admin without a mortgage role on nothing. Its English copy lives in `lib/mortgage-requests/cms-strings.ts`, not `messages/`. An action whose email didn't go says so (`warning: true` on its result; `lib/mortgage-requests/sends.ts`), never "Sent".
- The CMS is a light CRM: the team shares an application with its partner banks by hand, and the site holds no bank list, packages, links or letters (0156 dropped them, with C5's decision page). A Fast Pre-Approval's status is only `open` or `declined` (0157, 0158); where an open file stands is its **stage**, a row in `mortgage_stages` (`lib/mortgage-requests/stages.ts`; seeded New, In Review, Accepted, Pre-Approved, Valuation, Final Offer Letter, Registration, Disbursed). The owner or the Head moves a file freely, any stage to any, with no checks (`mortgage_move_stage()`: C2's "Move to stage" or a board drop); new requests land on the first stage. A stage marked *Answers the applicant* (`stops_clock`) stops the 24-hour clock the first time a file reaches it; *Closes the file* (`closes_file`, Disbursed) closes it, and moving off reopens. A re-upload request keeps the stage and only pauses a running clock (no Awaiting applicant). `declined` (`mortgage_decline()`, from any stage, emails the applicant; "no bank made an offer" only once a stage stopped the clock) sits beside the stages, and moving a declined file onto a stage reopens it. Consultancy keeps its own statuses. C2's "Record a withdrawal" (`mortgage_withdraw_consent()`) still records a withdrawn consent.
- Every request becomes a Salesforce `Lead__c` (0160): the lead-sync cron sends name, email, mobile, the service ("Fast Pre-Approval (24-hour)" / "Mortgage Consultancy") and the request's profile, never a document, consent or date of birth (`lib/salesforce/mortgage-leads.ts`, docs/SALESFORCE.md); every lead, enquiry or mortgage, carries `Preferred_Languages__c`: `Arabic` from /ar, `English` from the English site. `@example.com` samples are skipped. Deleting a synced request queues its CRM record in `salesforce_lead_erasures` for pseudonymisation.
- Deadline maths only in the SLA module (`lib/mortgage-requests/sla.ts`). UI never computes deadlines. The 24-hour promise runs on working hours (decision D11): a budget of working time against `mortgage_settings.working_hours` minus `mortgage_holidays`.
- Database tests run against a local Supabase stack, never production: `npm run db:local:reset` (Docker; applies every migration, then seeds the designs' data), then `npm run test:db`. The default `npm run test:run` skips them.
- The applicant flow is its own route group, `app/[locale]/(mortgage)/`, with its own shell. Its words are editable in Pages & blocks → Wizards → Mortgage application (`lib/master-pages/wizards.ts`, built from `messages/*/mortgage.json`; the layout lays the stored edits over the catalogue): a new message appears there by itself, and a counted phrase (ICU plural) doesn't. In English and Arabic since 22 Oct 2026 (D12): `/ar/mortgages/…` is the same flow right to left, entered from any /ar page (links localise like every other); the request's `locale` is the language they applied in, which every email and the Salesforce lead's language follow, and the consent is stored as the page showed it, editor's wording and language included (`server/consent-wording.ts`). Numbers in the copy are bidi-isolated for /ar in one place (`getMortgageMessages`). Its strings are the route-scoped `mortgage` namespace, and copy that isn't final yet is listed in `lib/mortgage-requests/copy-status.ts`. Public pages ask `isMortgageFlowPublic()` (`lib/queries/mortgage-flow.ts`) before showing an entry point.
- The flow's e2e specs submit real applications, so they run only against the local stack: `MORTGAGE_E2E_BASE_URL=http://localhost:3107 npx playwright test -c playwright.mortgage.config.ts`. CI's e2e job skips them.
- Secure links (`/mortgages/r/[token]`: W8's re-upload and the pre-approval invite, `lib/mortgage-requests/server/links.ts`): the token is the URL and only its hash is stored; a code first (five wrong tries lock the link for good), then a two-hour httpOnly session per link. They are not behind the flag. A link's email is sent by its action, never the outbox, which can't hold a token. Locally, emails are dry runs: W8's e2e points a new link at its own token and code through the database container.
- Mortgage files live only in the private mortgage bucket. Never return a public or long-lived URL. Every open or download writes a `mortgage_events` row first.
- `mortgage_events` is append-only. Only retention and erasure may delete (0151 sets `mortgage.purge` inside their functions), and both delete bucket objects before the rows that point to them. A data-subject erasure (`/admin/dsr`) deletes a subject's mortgage requests outright; the retention job stays off until `retention_months` is set (D7).
- Security and operations: [docs/mortgage/SECURITY-REVIEW.md](docs/mortgage/SECURITY-REVIEW.md) (each control and gap, SR-n; every code item fixed in Phase 7 step 2) and [RUNBOOK.md](docs/mortgage/RUNBOOK.md). Mortgage roles are granted in SQL, or by giving someone the **Mortgage Admin** staff role at `/admin/users` (0165: it makes them Head, sees only `/admin/mortgages` and Mortgage stages, and `is_staff()` refuses them every other table), and a trigger audits every change: name yourself and why with `mortgage.audit_actor` / `mortgage.audit_note` (RUNBOOK §6). Error reports pass through `lib/pii-scrub.ts` and Sentry events through `lib/sentry-scrub.ts`; any URL a tool records goes through `lib/secure-link-redaction.ts`.
- **Production holds SAMPLE requests** for the client's walkthrough (since 1 Oct 2026): references `BZM-26-9xxx`, applicants at `@example.com` (0156 dropped the sample banks with the bank tables). `scripts/mortgage-demo/clear.ts --yes` erases them; it must run before the flag goes public (RUNBOOK §11). The demo mode of `scripts/db-local/seed-mortgage.ts` made them ([scripts/mortgage-demo/README.md](scripts/mortgage-demo/README.md)).
- No PII in logs, Sentry, `error_events` context or analytics.
- Migrations are forward-only.
- End every phase by updating PROGRESS.md: what was built, deviations from SPEC, open TODOs.

## Deviations from the original spec

Four choices in the stack diverge from the original brief. Don't try to "fix" them back to the spec without reading the ADR first — most are two-layer architectures where the spec's choice was added later as a progressive enhancement, not replaced.

| Spec said | We use | Why | ADR |
|---|---|---|---|
| Meilisearch | Postgres FTS baseline + Meilisearch when configured (Sprint 12) | Local/preview run on FTS; prod with Meilisearch creds gets typo tolerance. ID-only index contract keeps RLS as the boundary. | [ADR-0001](docs/decisions/ADR-0001-postgres-fts-with-meilisearch-fallback.md) |
| Mapbox GL JS | MapLibre GL for tiles + Mapbox APIs for geocoding/isochrones (Sprint 12) | Avoid metered map loads on preview/e2e/lhci; pay only for the API calls that need Mapbox quality. | [ADR-0002](docs/decisions/ADR-0002-maplibre-tiles-with-mapbox-apis.md) |
| Inngest | Vercel Cron + Bearer secret (9 jobs) | Jobs are idempotent and fit one execution; durability not yet load-bearing. **Known gap**: silent-failure surface grew with minute-cadence crons. | [ADR-0003](docs/decisions/ADR-0003-vercel-cron-over-inngest.md) |
| Mailchimp | Postgres `newsletter_subscribers` source of truth; newsletters written and sent from `/admin/newsletter` through Resend (Mailchimp retired and its code removed) | One DSR surface, one email system; Mailchimp was never switched on in production. | [ADR-0004](docs/decisions/ADR-0004-postgres-newsletter-with-mailchimp-campaigns.md), [ADR-0009](docs/decisions/ADR-0009-own-newsletter-sender-over-mailchimp.md) |

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript |
| Styling | Tailwind v4 with OKLCH tokens + shadcn/ui primitives |
| Fonts | Instrument Serif (display), Geist (UI), JetBrains Mono (data) — `next/font/google`; Arabic is IBM Plex Sans Arabic by default and CMS-overridable per role (`/admin/settings/typography`) |
| DB / Auth / Storage / Realtime | Supabase (single platform, MCP-managed) |
| Forms | react-hook-form + zod |
| Icons | lucide-react |
| Maps | MapLibre GL JS (tiles) + Mapbox APIs (geocoding, isochrone) ([ADR-0002](docs/decisions/ADR-0002-maplibre-tiles-with-mapbox-apis.md)) |
| Search | Postgres FTS baseline + Meilisearch progressive enhancement ([ADR-0001](docs/decisions/ADR-0001-postgres-fts-with-meilisearch-fallback.md)) |
| Vector embeddings | pgvector inside Supabase Postgres + Voyage AI for embeddings |
| LLM | Anthropic Claude (Haiku for tool calls, Sonnet for synthesis) — AI Concierge live |
| Background jobs | Vercel Cron + Bearer secret, 7 scheduled jobs ([ADR-0003](docs/decisions/ADR-0003-vercel-cron-over-inngest.md)) |
| Email | Resend for everything — transactional and the newsletter (docs/NEWSLETTER.md, [ADR-0009](docs/decisions/ADR-0009-own-newsletter-sender-over-mailchimp.md)); Postgres the source of truth |
| WhatsApp | Meta WhatsApp Business Cloud API |
| PDFs | @react-pdf/renderer (mortgage scenarios, valuation reports, analytics snapshots) |
| Observability | Sentry + PostHog + Vercel Analytics |
| Tests | vitest (units) + Playwright (e2e) + Lighthouse CI |
| Hosting | Vercel |

## Commands

| Task | Command |
|---|---|
| Dev server | `npm run dev` → http://localhost:3000 |
| Production build | `npm run build` |
| Lint | `npm run lint` |
| Type-check | `npm run typecheck` |
| Unit tests (vitest) | `npm run test:run` |
| Vitest watch / UI | `npm test` / `npm run test:ui` |
| E2E (Playwright) | `npm run test:e2e` |
| Lighthouse CI | `npx lhci autorun` |
| Regenerate Supabase types | `npm run db:types` |
| Seed local DB | `npm run db:seed` |

CI gate (run all six before requesting review — these are CI's `lint-test`,
`build` and `routes` jobs, in their order):

```
bash scripts/check-migrations.sh && npm run lint && npm run typecheck && npm run test:run && npm run build && npm run check:routes
```

`check:routes` compares the build's prerendered routes and revalidate
intervals against `scripts/ci/route-render-baseline.json`. It is the one that
catches a page silently changing rendering mode — e.g. a static page that
starts reading the CMS and so needs an interval. When a change is intentional,
edit the baseline for **only** the routes it names: a full `--write-baseline`
also renames three `opengraph-image` routes on some machines, and that churn
is local rather than something CI sees.

## Where things live

```
app/
  layout.tsx               # fonts, theme, toaster, analytics, posthog
  globals.css              # design tokens + shadcn variables
  (public)/                # public marketplace + auth pages
    layout.tsx             # PublicNav + main + PublicFooter
    page.tsx               # home
    forgot-password/       # staff password recovery (Resend token link)
  staff-invite/            # accept an invite / set a new password
  _actions/auth.ts         # sign-in + sign-out, shared by both doors
  (admin)/                 # CMS — staff-only (auth-gated by middleware)
    layout.tsx             # CmsShell
    admin/page.tsx         # /admin dashboard
components/
  ui/                      # shadcn primitives — re-add via `npx shadcn add <name>`
  brand/                   # Bazar-specific composed components
lib/
  forms/                   # Forms Manager: registry of every public lead form,
                           #   resolver (DB over code defaults), validator,
                           #   submission mapping, and `overrides.ts` — the
                           #   diff a `control: "labels"` form hands its own
                           #   bespoke component, plus the registry pin its
                           #   saves are held to. See docs/FORMS.md.
  page-builder/            # Page Builder: catalogue of reusable public
                           #   sections, document parse/resolve, batched data
                           #   loader, values→props adapters, publish gate.
                           #   See docs/PAGE_BUILDER.md.
  internal-links/          # Internal links in articles: an article's cards and
                           #   text links to area guides, projects and listings.
                           #   Stored in the body HTML by record id (no table,
                           #   no migration), validated by the sanitiser, looked
                           #   up live at render — one query per kind — so a
                           #   rename still links, a repriced listing shows
                           #   today's price and an unpublished one vanishes
                           #   instead of 404-ing. Also the English→Arabic
                           #   block copy. The TipTap node is
                           #   lib/tiptap/internal-link.ts; the picker lives in
                           #   admin/blog and reuses admin/_fields' record
                           #   picker vocabulary.
                           #   See docs/INTERNAL_LINKS.md.
  content-assets/          # Content Assets: the token vocabulary and its
                           #   scoping rules, plus the SYSTEM email registry —
                           #   every email the site sends (28 rewritable + the
                           #   advisor reply), each bound to its built-in
                           #   template and a sample (system-emails.ts) so the
                           #   admin preview IS the send path. Bodies are
                           #   sanitised rich text (email-html.ts); the logo,
                           #   colours and footer come from
                           #   `site_settings.email_branding` (email-brand.ts)
                           #   and wrap built-ins too. `form_reply` assets
                           #   (0128) are whole emails an editor assigns to
                           #   public forms via `forms.reply_asset_id`;
                           #   usage.ts derives, from the forms registry, which
                           #   page and form sends each email. Resolution is
                           #   assigned-reply-wins, then published-row,
                           #   then code template — so a draft (or an
                           #   unreadable row) sends the built-in copy.
                           #   Arabic is a twin column per asset (0129), chosen
                           #   by the LEAD's locale at send time, RTL shell and
                           #   panels included; English is the floor when a
                           #   twin is unwritten. See docs/CONTENT_ASSETS.md.
  archived-guides.ts       # Guides taken off the site, each with the article or
                           #   category its old address redirects to. Guides are
                           #   code pages with no draft status, so this list is
                           #   the switch: remove a line to bring one back.
  enquiries/               # Reading a lead back for the desk: which form and
                           #   page it came from (origin.ts — `enquiries.form_key`
                           #   or the submission log's, and `source_path`), its
                           #   answers humanised in the form's order (answers.ts),
                           #   the at-a-glance strip (profile.ts) and phone/email
                           #   matching for the same person (same-person.ts).
  card-labels.ts           # Card labels: the vocabulary of chips a property or
                           #   development card wears over its image, plus the
                           #   rule for which of them one listing shows. The
                           #   vocabulary is CMS-editable
                           #   (`site_settings.card_labels`,
                           #   /admin/settings/card-labels); assignment lives in
                           #   `properties.flags.labels` and
                           #   `developments.meta.labels`, both free-form jsonb
                           #   that already existed. The two legacy booleans
                           #   (`exclusive`, `vacant_on_transfer`) are read as
                           #   assignments, so nothing regresses untagged.
  preferences/unit-labels.ts
                           # The site-wide currency + area-unit dictionary:
                           #   "AED"/"ft²" and their Arabic equivalents, keyed
                           #   by locale, overridable per client from
                           #   /admin/settings/units. Every label-emitting
                           #   formatter reads it; the label-free maths ones
                           #   (convertArea, toFt2, toAed) do not. English
                           #   leads a figure, Arabic trails it, and that rule
                           #   is derived from the locale rather than stored.
  master-pages/library.ts  # Section library: content owned by the SITE, not by
                           #   a page — client testimonials, the partner
                           #   ecosystem, the shortlist drawer's copy and the
                           #   compare page's. One document each, read by every
                           #   surface that places them (the partner list feeds
                           #   /partners, /about and the home logo strip), so an
                           #   edit lands everywhere at once.
                           #   Edited at /admin/pages/sub/section.
  partners/                # The banking and regulatory institutions as they
                           #   ship in code: the catalogue the partner-ecosystem
                           #   section seeds itself from, plus the logo
                           #   resolver — an editor's upload wins, then the PNG
                           #   in /public/partners matched on slug or name, then
                           #   the card sets the name in type.
  master-pages/developer-page.ts
                           # Developer profile pages: the wording all 32
                           #   /developers/<slug> pages share — crumb, both
                           #   headings, both buttons, the empty state. One
                           #   document, `{name}` substituted per page.
                           #   Edited at /admin/pages/sub/developer/copy.
  master-pages/development-page.ts
                           # Project pages: the eyebrow, heading and standfirst
                           #   above every band on every /developments/<slug>
                           #   page — the words that are the same on all of
                           #   them. One document, `{name}` `{area}`
                           #   `{developer}` `{plan}` `{available}` `{total}`
                           #   substituted per page, so a newly created project
                           #   reads correctly with nothing typed. A project's
                           #   own override still wins, and the per-project
                           #   editor shows this wording greyed in each empty
                           #   box. Edited at
                           #   /admin/pages/sub/development/copy.
  master-pages/property-page.ts
                           # Listing pages: the eyebrow and heading above each
                           #   band on every /p/<slug> page, the enquiry card
                           #   and dialog, the advisor card's label and button,
                           #   and the FAQ questions every listing shares. One
                           #   document, `{reference}` `{title}` `{area}`
                           #   `{advisor}` `{type}` substituted per listing and
                           #   bidi-isolated on /ar. Edited at
                           #   /admin/pages/sub/property.
  master-pages/agent-page.ts
                           # Advisor profile pages: the wording every
                           #   /agents/<slug> page shares — crumb, pull quote,
                           #   the Call / WhatsApp / Email labels and the
                           #   WhatsApp message, and the eyebrow and heading
                           #   above each band. One document
                           #   (`subpage/agent-copy/shared`), `{name}`
                           #   `{first_name}` substituted per advisor and
                           #   bidi-isolated on /ar. Each advisor also has a
                           #   document of their own, filed by user_id so a
                           #   slug rename cannot orphan it
                           #   (`subpage/agent/<user_id>`,
                           #   `AGENT_SECTIONS` in subpages.ts): which bands
                           #   show, their order, and overrides of any shared
                           #   field, shown greyed in each empty box. Edited at
                           #   /admin/pages/sub/agent (index, copy, per advisor).
                           #   The advisor's name, portrait, bio and contact
                           #   details stay their team record (/admin/agents).
  master-pages/cards.ts    # Cards: card-shaped blocks that repeat across many
                           #   pages — the project advisor card (pull quote,
                           #   buttons), the listing advisor and enquiry cards.
                           #   A card is a LENS onto a section of an existing
                           #   shared-copy document, not a second store: saving
                           #   one splices that section back in. Adds a live
                           #   preview of the real component (EN/AR, any
                           #   project) and a report of projects whose own
                           #   wording beats the card, with a one-click hand-back
                           #   for the ones that match it word for word.
                           #   Edited at /admin/pages/cards.
  master-pages/search-headers.ts
                           # Search-results headers: the eyebrow, headline and
                           #   sub-title above the filter bar plus the page's
                           #   own <title>/<meta description>, one document per
                           #   search facet (7 facets over 6 routes). Read by
                           #   SearchList and by each route's generateMetadata;
                           #   edited at /admin/pages/sub/search.
  master-pages/page-faqs.ts
                           # Page FAQs: the questions at the foot of every
                           #   guide, service page, tool and developer profile
                           #   (pages whose body is code copy, so no document
                           #   of their own). One `subpage/faq/<key>` document
                           #   each (`guide-`, `service-`, `tool-`,
                           #   `developer-<slug>`), shipped EMPTY: no saved
                           #   questions = no FAQ rendered. `PageFaq` renders
                           #   them; the shared marketing `Faq` and `HomeFaqs`
                           #   emit `FAQPage` JSON-LD (`faq-json-ld.tsx`).
                           #   Edited at /admin/pages/sub/faq; content comes
                           #   from scripts/faq-programme/ (run.mjs, kind
                           #   "faqdoc").
  env.ts                   # zod-validated env loader (use `env.X`, never raw process.env.X)
  utils.ts                 # cn() helper
  posthog.tsx              # client analytics provider (no-op without keys)
  supabase/
    server.ts              # server client (cookies-aware)
    browser.ts             # browser client
    proxy.ts               # session refresh + auth gating (Next.js 16 convention)
db/
  types.ts                 # generated from Supabase schema
supabase/
  migrations/              # versioned SQL files; apply via Supabase MCP
proxy.ts                   # session refresh + route gating (replaces middleware.ts in Next.js 16)
instrumentation.ts         # Sentry server init
instrumentation-client.ts  # Sentry browser init
docs/
  PROJECT_UNDERSTANDING.md
  decisions/               # ADRs — read these before assuming the spec is current
  INTEGRATIONS.md          # how Meilisearch / Mapbox / Resend wire up
```

## Route groups

We use three route groups under `app/`:

- `(public)/` — the marketplace. No auth, no sign-in: **there are no customer accounts.**
- `(staff-auth)/` — the staff door (`/admin/login`), reachable while signed out.
- `(admin)/` — staff-only (`/admin/*`). Auth-gated **and** role-gated (`role ∈ {admin, editor, agent, marketing, support}` on the `staff` table).

Customer accounts were removed — see
[ADR-0005](docs/decisions/ADR-0005-remove-customer-accounts.md). Anything still
pointing at `/sign-in`, `/sign-up`, `/magic-link` or `/account/*` permanently
redirects to `/admin/login`; `app/(account)/` and `app/(public)/(auth)/` no
longer exist. Staff recover their password at `/forgot-password`, which issues
a Resend link — Supabase Auth sends no email at all.

## Component conventions

- **`components/ui/*`** — shadcn primitives (Button, Input, Dialog, etc.). Don't modify directly; re-add with `npx shadcn@latest add <name>` to upgrade.
- **`components/brand/*`** — Bazar composed components (Wordmark, ListingCard, PublicNav, PublicFooter, CmsShell, Eyebrow, PlaceholderImage). Use Tailwind utilities + brand tokens.
- Prefer **server components** by default. Only mark `"use client"` when you need hooks, browser APIs, or stateful interactivity.
- Forms: react-hook-form on the client + zod schema on the server (server action validates with the same schema).
- Icons: `lucide-react` — minimal stroke style matches the design language.

## Styling conventions

- Use the brand color utilities: `bg-bz-bg`, `text-bz-ink`, `border-bz-border`, etc. — these are mapped from OKLCH tokens in `globals.css`.
- shadcn's semantic tokens (`bg-background`, `text-foreground`, `bg-primary`, etc.) are aliased to Bazar tokens, so shadcn primitives render in-brand automatically.
- Display type uses the `.serif` class (Instrument Serif). Use it for `h1`/`h2`, hero headlines, and pull quotes.
- Eyebrow labels: use the `<Eyebrow>` brand component or the `.eyebrow` class — 11px uppercase tracking-wide, muted color.
- Numbers and references use `.mono` (JetBrains Mono) for visual rhythm.
- Dark mode: `.dark` class on `<html>`. All tokens have dark-mode equivalents in `globals.css`.

## Env

All env vars are loaded via `lib/env.ts` (zod-validated). Don't read `process.env.X` directly outside of `lib/env.ts`.

- See `.env.example` for the full list.
- Required once Supabase is provisioned: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- Optional: `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_DSN`.

## Database (Supabase)

- All schema changes go through `supabase/migrations/` and are applied via the **Supabase MCP** `apply_migration` tool.
- Regenerate types with `npm run db:types` (calls `mcp__supabase__generate_typescript_types` and writes to `db/types.ts`).
- RLS is enabled on every table. Permission model lives in Postgres policies, not app code.
- For migrations affecting policy, also re-run the type generator.
- **A new public column on `site_settings` needs a `grant select (…) to anon` in the same migration.** That table is the only one with column-level grants (0096/0097), and an ungranted column fails the *whole* PostgREST select — so the symptom is every public page silently falling back to code defaults, not an error. Every other table uses table-wide grants plus RLS and needs nothing.
- **Public text columns need an Arabic twin** (`description` → `description_ar`) and an entry in `lib/i18n/domains.ts`. See [docs/I18N.md](docs/I18N.md).

## Deploy flow

- `main` branch auto-deploys to production: https://www.bazarrealestate.ae
- Pull requests get a preview deployment only when a commit message contains
  `[preview]` (`scripts/vercel-ignore-build.sh`).
- CI builds once per run, in its `build` job, and E2E, both Lighthouse jobs and
  `check:routes` use that build. Before prerendering, `build` waits while Vercel
  is building `main` or the commit under test (`scripts/ci/wait-for-vercel.mjs`):
  every build reads the one Supabase project production serves from, and
  overlapping them is what failed #553's deploy.
- Once env vars are set in Vercel for production + preview, Supabase + Sentry + PostHog will activate automatically.

## Project status

**Sprint 13 complete.** What's live in production today:

- **Catalogue & search** — properties, developments, areas, developers, media assets (RLS on every table). Postgres FTS baseline; Meilisearch index synced daily for typo-tolerant search. pgvector + Voyage AI embeddings for semantic similarity.
- **Public marketplace** — `/buy`, `/rent`, `/off-plan`, `/commercial`, `/p/[slug]`, `/off-plan/launches` (every published project in one grid — three to a row on a desktop, two on a phone — where the New Projects rail's "View every launch" leads; its words and the projects it leads with are a master page, **All launches**, at `/admin/pages/master/launches`), filter bar with bed/bath/type/area/price + Sprint 4b extensions (ft², year, tenure, furnishing, amenities, verified-only, advisor) via the MoreFiltersDrawer, three views (grid / list / map), pagination, MapLibre map with Mapbox isochrone commute-time overlay, draw-area-on-map tool.
- **Editorial & content** — `/insights` blog with category routing and **internal links** (cards and text links to area guides, projects and listings, placed anywhere in an article, as many as it needs, from the blog editor's **Internal link** button — docs/INTERNAL_LINKS.md), `/pages/[slug]` block-based editor, `/about`, `/agents`, `/agents/[slug]`, `/services` + 5 sub-pages, `/areas/[slug]` guides (and a **Local Expertise** band of area cards — Nareel Island large, then Mohammed Bin Zayed City, Shakhbout City, Al Bateen over Al Bahia, Al Falah, Khalifa City — on the home page (above the List-your-property form) and `/areas`, each page's own master-page section picking areas by slug and taking name, link and photo from the area record: `lib/master-pages/sections/expertise.ts`), `/developers/[slug]` profiles, `/contact`.
- **AI Concierge** — `/concierge` route with Claude Haiku function-calling, streaming SSE, hand-off to human advisor.
- **Tools** — `/tools/valuation` (DLD-comparable model + PDF download), `/tools/mortgage` (Central-Bank-rate aware + PDF; ten reorderable Pages & blocks sections, and while the mortgage application is open its hero is the application's first step, with every start on the page leading into it), `/tools/compare`.
- **Admin CMS** — properties (publishability gates, agent assignment, bulk reassign/off-market/archive), developments, enquiries (auto-reply + escalation crons, threads, assignment, admin-only archive with restore; each lead shows the form it came through, the exact page — slug and `/ar` included — with a link to that page's editor, every answer read back in the form's own order and wording, an at-a-glance strip of intent / budget / timeline / language, the same person's other enquiries matched on email or phone, and its Salesforce sync state — `lib/enquiries/`), valuations, audit log + bulk-operations view, users + roles, settings (integrations panel for Meilisearch / Mapbox / Resend; **Mortgage** — the calculator's opening scenario, closing-cost percentages, Central Bank LTV tiers and DBR thresholds; **Units & currency** — the words prices and areas are written with in Arabic, overriding the shipped "درهم" / "قدم²"; **Card labels** — the vocabulary of chips a property or development card wears over its photograph, each with an Arabic twin and one of five colours, ticked per listing in the property wizard, the property edit rail and a development's CMS page; **Property fields** — the amenity taxonomy, every row with an editable Arabic twin, which is the only place an amenity's Arabic can live because listings store the English word; the property and development editors write new amenities straight into it), pages, blog, analytics with PDF export, **Forms Manager** (every public lead form's visibility, copy, CTA, field list/types/order + its responses — `/admin/forms`; the home hero's search bar, tabs and all, at `/admin/forms/search-bar`; forms a bespoke component draws are `control: "labels"` — every question, placeholder and answer editable, the layout not, starting with the `/services/sell` owner wizard; the message a form's box opens already holding — "I'd like to know more about {reference}." — is copy with an Arabic twin too), **Page Builder** (campaign landing pages assembled from pre-built sections, draft/preview/publish, served at `/lp/<slug>` — `/admin/page-builder`; its *Project sections* place a project's own key facts, payment plan and calculator, master plan, floor plans and map on a campaign, read live from the project's record in one query, and a *Project launch* preset builds the whole page from one project pick; listing, project and advisor fields pick through a searchable picker that shows each record's photo, reference, beds, size, price and sale/rent, because a title alone is ambiguous), **Footer** (the site footer's columns, links, socials, contact entries and legal line, each with an Arabic twin — `/admin/footer`), **Sections** (site-wide content edited once and rendered wherever it is placed, at `/admin/pages/sub/section` — client testimonials, the **partner ecosystem** (every bank and regulator's name, relationship line, group and logo, each with an Arabic twin, feeding /partners and the logo strip on the home page and /about), the shortlist drawer and the compare page), **Mortgage stages** (the stages a Fast Pre-Approval moves through on the mortgage board — rename, add, delete, reorder, and per stage whether it stops the 24-hour clock or closes the file — `/admin/pages/mortgage-stages`), **Cards** (the card-shaped blocks every project or listing page repeats — the project advisor card's eyebrow, pull quote and buttons, and the listing advisor and enquiry cards — each with its Arabic, a live preview of the real card for any project in either language, and the list of projects whose own wording overrides it — `/admin/pages/cards`), **Agents** (the `/agents` team page — its headline, the heading and intro of each desk and the WhatsApp message on every advisor card — as a master page at `/admin/pages/master/agents`; and every `/agents/<slug>` profile under Sub-pages → Agents: the crumb, pull quote, button labels and band headings they all share at `/admin/pages/sub/agent/copy`, and one page per advisor at `/admin/pages/sub/agent/<slug>` that hides or reorders its bands and overrides any of that wording for that advisor alone; the advisor's own name, portrait, bio and contact details remain their team record), **Search results** (the eyebrow, headline and sub-title above the filter bar on each of the six search routes, plus the title and description each publishes to a search engine, each with an Arabic twin — `/admin/pages/sub/search`), **Arabic type** (upload the client's licensed Arabic faces and assign one to each of four typographic roles — headings, body/UI, eyebrow labels, numerals — plus a weight for the headings and eyebrow roles, so a family's Bold can be the one headings are drawn in; restyles every Arabic page at once, with a kill switch back to the shipped face — `/admin/settings/typography`), **Developer page copy** (the crumb, both section headings, both buttons and the empty state shared by every `/developers/<slug>` profile, with a `{name}` token and an Arabic twin — `/admin/pages/sub/developer/copy`), **Project page copy** (the eyebrow, heading and standfirst above all fifteen bands on every `/developments/<slug>` page, each with an Arabic twin and tokens for the project's name, area, developer, payment-plan name and unit counts; already filled in, so a newly created project needs nothing typed, and the per-project editor shows the shared wording greyed in each empty box — `/admin/pages/sub/development/copy`), **Property page copy** (the eyebrow and heading above every band on every `/p/<slug>` listing, the enquiry card and the dialog "Send to advisor" opens, the lead-advisor card's label and button, the valuation prompt, the FAQ heading and the questions shown on every listing, and the nearby-listings rail — each with an Arabic twin and tokens for the listing's reference, title, area, advisor and property type; the FAQ entries written from a listing's own facts stay in the catalogue because they carry bedroom and bathroom counts — `/admin/pages/sub/property`), **Content assets** (`/admin/content-assets` — *Site emails*, a gallery of all twenty-nine emails the site sends, each rendered for real in an iframe and twenty-eight of them rewritable in a rich-text editor with buttons, images and fields, a live desktop/phone preview and a send-me-a-test button, each overriding its built-in template only while published; *Form replies*, every one of the 22 public forms mapped to the email its visitor receives — with the page and path it sits on — and a reply an editor writes once and assigns to as many forms as they like; *Outreach*, the email and WhatsApp copy an advisor sends by hand from the enquiry composer; and *Email design*, the logo, colours and footer every email — built-in or rewritten — is wrapped in; every screen has an **EN | العربية** toggle, and a lead who filled in an Arabic form is answered from the Arabic twin, right-to-left, falling back to the English when none is written), **Newsletter** (`/admin/newsletter` — every subscriber with status, language and source, re-send confirmation to pending addresses; and a newsletter composer in the Content assets editor, starting blank or from a layout filled with the newest listings, launches and articles: Write (a **From name** per newsletter — e.g. the project it markets — on the Sender settings' address, with an Arabic twin, blank = the settings name, 0177; English, optional Arabic edition — translated by machine or copied from the English; **Feature** blocks place up to six listings, projects, articles or area guides as cards, grid or list, stored by record id and drawn live in each reader's language at send time; links and images can point at any published page), Audience (all / English / Arabic confirmed subscribers), Review & send — live desktop/phone preview, send-me-a-test, send now or schedule; delivered through Resend batches by the `newsletter-send` minute cron, each with its own unsubscribe link and one-click headers; Resend's delivered / bounced / spam events come back through `/api/webhooks/resend`, so each campaign reports what reached the inbox, a hard-bounced address is marked Bounced and a spam report unsubscribes — docs/NEWSLETTER.md).
- **Compliance** — PDPL DSR export + delete flows, cookie consent banner, all legal pages (`/legal/privacy|terms|cookies`).
- **Integrations** — Meilisearch sync, Voyage embeddings backfill, Mapbox geocoding + isochrones, Sentry, PostHog (consent-gated, with sign-in identify), Vercel Analytics, syndication push to portals, DLD weekly import, BRN validation, permit expiry alerts, **Salesforce** both ways — every enquiry out to `Lead__c`, every listing the CRM publishes in to `properties` as a draft — once: from then on the website owns every field, photo and the status, and the sync never touches it again, a CRM withdrawal included (0166) — with drafts still to come held, hidden and mapped at `/admin/properties/salesforce`; and every area added or renamed on the website out to Salesforce's `Area__c` / `Sub_Area__c` picklists through Levarus's Website Locations API (0169: a trigger on `areas` queues it, the area action sends it, the lead-sync cron retries; since 0172 a CMS delete — and the old place of a moved area or renamed sub-area — goes as a `DELETE`, which Salesforce deactivates; deletes from before 0172 sit `held` until released by hand) (docs/SALESFORCE.md).
- **Infra** — 132 migrations, 80+ vitest specs, Playwright specs, 9 cron jobs, full CI gate.
  **Cron status**: `CRON_SECRET` is set in Production + Preview as of 23 Sept 2026, so the Vercel jobs run. Failures are visible at **/admin/settings/health** — `lib/observability.ts` writes deduplicated errors to `error_events` and every job stamps `cron_heartbeats`, so a job that has stopped shows as late without anything needing to send a message (0134). A daily digest at 07:00 emails every active admin (or only the addresses in `HEALTH_DIGEST_RECIPIENTS` when set), but only when there is something to report. Sentry is optional: set a DSN and every report forwards there as well. One gap remains: the pg_net → Supabase Edge Function path for the enquiry auto-reply (migration 0030) is still undeployed with `app_settings` empty — deliberately. Each intake action acknowledges its lead inline and stamps `ack_sent_at` when the email goes out (`lib/enquiry-acknowledgement.ts`); the minute cron only sweeps up sends that failed, a minute after the lead arrives, and never acknowledges a valuation lead (its route sends, and stamps, its own confirmation). Deploying the function would be a third sender and double-acknowledge every lead again. See docs/FOLLOWUPS.md.

See [docs/PROJECT_UNDERSTANDING.md](docs/PROJECT_UNDERSTANDING.md) for the full roadmap and what's next.

## Repo

- Code: https://github.com/ayushkbhatia/bazar-real-estate-cms (private)
- Production: https://www.bazarrealestate.ae
- Vercel project: `ayushkbhatia-7383s-projects/bazar-real-estate-cms`
