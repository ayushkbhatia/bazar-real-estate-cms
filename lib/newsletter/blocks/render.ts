/**
 * A block design → the email: HTML an inbox can draw, and its plain text.
 *
 * Email HTML is its own dialect. Everything here is tables and inline styles;
 * the <style> elements only scale the whole email down on a phone and keep
 * its colours in dark mode (clients that drop them show the desktop sizes in
 * a fluid column, which still reads). The column is up to 600px wide, each
 * block a full-width row with its own background, so a band of colour
 * runs edge to edge of the email the way a launch mailer's does.
 *
 * Arabic: the whole document is `dir="rtl"`, on <html>, <body> and every
 * table (Outlook.com strips it from the document), in fonts the recipient
 * already has; "start" and "end" turn round; nothing Arabic is letter-spaced
 * or upper-cased (spacing breaks the joins between letters).
 *
 * Every value reaching HTML is escaped here; links go through `href`, which
 * allows https, http, mailto, tel, a page on the site, or a {{token}} — and
 * nothing else, so a stored `javascript:` is drawn as plain text.
 */

import { emailLogoUrl, escapeEmailHtml as esc } from "@/lib/email-templates";
import { mediaPublicUrl } from "@/lib/media";
import { brandArabicFont } from "@/lib/content-assets/email-arabic-font";
import { emailImageUrl, isMediaKey, type EmailImageOptions } from "@/lib/newsletter/email-image";
import type { EmailBrand } from "@/lib/content-assets/email-brand";
import type { EmailFeatureBlock } from "@/lib/content-assets/email-feature";
import type { EmailLocale } from "@/lib/content-assets/tokens";
import { fillUrl, mixHex } from "@/lib/newsletter/fill";
import { amenityIcon, amenityIconUrl } from "./amenity-icons";
import { SOCIAL_NETWORKS } from "./catalogue";
import { localText, normaliseDesign } from "./document";
import type { Block, Design, DesignSettings, ImageValue, Props } from "./types";

export type DesignRenderContext = {
  locale: EmailLocale;
  brand: EmailBrand;
  /** The site's address, no trailing slash: page links and the icons are built on it. */
  siteUrl: string;
  /** {{token}} values — the newsletter's site links and this reader's unsubscribe link. */
  values: Record<string, string>;
  subject: string;
  /** Draws a featured-records block in this edition; without it the block is left out. */
  features?: (block: EmailFeatureBlock) => { html: string; text: string } | null;
  /** The newsletter's own footer (the unsubscribe line), drawn under the last block whatever the design says. */
  footer: { html: string; text: string };
};

export type RenderedDesign = { html: string; text: string };

const COLUMN = 600;
const GUTTER = 40;
const INNER = COLUMN - GUTTER * 2;

const FONTS = {
  serif: "'Instrument Serif',Georgia,'Times New Roman',serif",
  sans: "Geist,'Helvetica Neue',Helvetica,Arial,sans-serif",
} as const;
const PAD: Record<string, number> = { none: 0, s: 16, m: 32, l: 52 };
const HEADING_PX: Record<string, number> = { s: 20, m: 26, l: 32, xl: 42 };

const TEXT_SCALE: Record<string, number> = { s: 0.85, l: 1.2 };

/** `px` at the size a text was given (`<key>_size`); unchanged when it has none. */
function sz(props: Props, key: string, px: number): number {
  const factor = TEXT_SCALE[String(props[`${key}_size`])];
  return factor ? Math.round(px * factor) : px;
}

type Ctx = DesignRenderContext & {
  settings: DesignSettings;
  rtl: boolean;
  text: string[];
};

// ── Small helpers ───────────────────────────────────────────────

function fill(s: string, values: Record<string, string>): string {
  return s.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, name: string) => values[name] ?? m);
}

/** A link field's value as an address an inbox may follow, or null. */
export function href(raw: unknown, ctx: Pick<Ctx, "values" | "siteUrl" | "locale">): string | null {
  if (typeof raw !== "string") return null;
  const value = fill(raw.trim(), ctx.values);
  if (!value) return null;
  if (/^(https?:\/\/|mailto:|tel:)[^\s"'<>]+$/i.test(value)) return value;
  if (/^\/(?!\/)[^\s"'<>]*$/.test(value)) {
    const keep = ctx.locale !== "ar" || /^\/(ar(\/|$|[?#])|api\/|_next\/)/.test(value);
    return `${ctx.siteUrl}${keep ? value : `/ar${value === "/" ? "" : value}`}`;
  }
  return null;
}

/** Whether an image field holds a media-library key the email image route can work on. */
function isKeyed(v: unknown): boolean {
  const key = v && typeof v === "object" ? (v as ImageValue).key : null;
  return typeof key === "string" && isMediaKey(key) && !!mediaPublicUrl(key);
}

/**
 * A photo behind `content` in Outlook for Windows, which draws no CSS
 * background: a VML rectangle filled with the image, the content in its
 * text box, grown to fit (`mso-fit-shape-to-text`). Every other client
 * ignores the conditional comment and uses the cell's CSS background.
 */
function outlookBackground(src: string, fallback: string, content: string, minHeight: number): string {
  return (
    `<!--[if gte mso 9]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:${COLUMN}px;height:${minHeight}px"><v:fill type="frame" src="${esc(src)}" color="${fallback}" /><v:textbox style="mso-fit-shape-to-text:true" inset="0,0,0,0"><![endif]-->` +
    `<div>${content}</div>` +
    `<!--[if gte mso 9]></v:textbox></v:rect><![endif]-->`
  );
}

/**
 * An image field's address. With a size, a media-library image goes through
 * the email image route — resized, re-encoded, cropped or tinted as asked
 * (lib/newsletter/email-image.ts); without one, or with no key, the stored
 * original.
 */
function imageUrl(v: unknown, ctx?: Pick<Ctx, "siteUrl">, size?: EmailImageOptions): string {
  if (!v || typeof v !== "object") return "";
  const img = v as ImageValue;
  if (img.key && ctx && size && isMediaKey(img.key) && mediaPublicUrl(img.key)) {
    return emailImageUrl(ctx.siteUrl, img.key, size);
  }
  return (img.key ? mediaPublicUrl(img.key) : "") || img.url || "";
}

function str(props: Props, key: string): string {
  return typeof props[key] === "string" ? (props[key] as string) : "";
}

/** Escaped, tokens filled, **bold**, [links](…) and line breaks — a paragraph's inline text. */
function inline(raw: string, ctx: Ctx, linkColor: string): string {
  let s = esc(raw);
  s = s.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, name: string) => (name in ctx.values ? esc(ctx.values[name]!) : m));
  s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label: string, target: string) => {
    const to = href(target.replace(/&amp;/g, "&"), ctx);
    return to ? `<a href="${esc(to)}" style="color:${linkColor};text-decoration:underline">${label}</a>` : label;
  });
  return s.replace(/\n/g, "<br>");
}

/** The same text as a reader of the plain-text part sees it. */
function plain(raw: string, ctx: Ctx): string {
  return fill(raw, ctx.values)
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, target: string) => {
      const to = href(target, ctx);
      return to ? `${label} (${to})` : label;
    });
}

function paragraphs(raw: string, ctx: Ctx, style: string, linkColor: string): string {
  const list = raw
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return list
    .map((p, i) => `<p style="margin:0 0 ${i === list.length - 1 ? 0 : 14}px 0;${style}">${inline(p, ctx, linkColor)}</p>`)
    .join("");
}

/** The site's Arabic face (Settings → Arabic type), or the built-in stack. */
function arabic(ctx: Pick<Ctx, "brand">) {
  return brandArabicFont(ctx.brand);
}

function font(ctx: Ctx, which: "heading" | "body" | "serif" | "sans"): string {
  if (ctx.rtl) return which === "heading" || which === "serif" ? arabic(ctx).heading : arabic(ctx).body;
  const choice = which === "heading" ? ctx.settings.headingFont : which === "body" ? ctx.settings.bodyFont : which;
  return FONTS[choice];
}

function alignOf(v: unknown, ctx: Ctx): "left" | "center" | "right" {
  if (v === "center") return "center";
  const start = ctx.rtl ? "right" : "left";
  const end = ctx.rtl ? "left" : "right";
  return v === "end" ? end : start;
}

function color(v: unknown, fallback: string): string {
  return typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v) ? v : fallback;
}

function rgba(hex: string, opacity: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, opacity)).toFixed(2)})`;
}

/** Light icons on a light ink (a dark band), dark ones otherwise. */
function iconTone(ink: string): "light" | "dark" {
  const n = Number.parseInt(ink.slice(1), 16);
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum > 0.6 ? "light" : "dark";
}

const dirAttr = (ctx: Ctx) => `dir="${ctx.rtl ? "rtl" : "ltr"}"`;
const TABLE = 'role="presentation" cellspacing="0" cellpadding="0" border="0"';

/**
 * A block's background as a cell's attributes and style: flat, or fading
 * top to bottom into `backgroundTo`. The fade is a stretched PNG
 * (lib/newsletter/fill.ts); the cell's colour is the one halfway between, so
 * a client that shows no background image still shows the band.
 */
function boxFill(props: Props, ctx: Pick<Ctx, "siteUrl">): { attrs: string; style: string } {
  const bg = color(props.background, "");
  if (!bg) return { attrs: "", style: "" };
  const to = color(props.backgroundTo, "");
  const src = to ? fillUrl(ctx.siteUrl, bg, to) : null;
  if (!src) return { attrs: ` bgcolor="${bg}"`, style: `background:${bg};` };
  const mid = mixHex(bg, to, 0.5);
  return {
    attrs: ` bgcolor="${mid}" background="${esc(src)}"`,
    // 1% overscan at each edge: a band seldom ends on a whole pixel, and a
    // fade stretched to exactly 100% left a hairline of the halfway colour
    // at the seam between two chained bands.
    style: `background-color:${mid};background-image:url('${esc(src)}');background-size:100% 102%;background-position:center center;`,
  };
}

/** One block's row: full width, its own background and vertical padding. */
function row(inner: string, props: Props, ctx: Ctx, opts: { gutter?: boolean; padding?: number } = {}): string {
  const fillOf = boxFill(props, ctx);
  const pad = opts.padding ?? PAD[String(props.padding ?? "m")] ?? 32;
  const gutter = opts.gutter === false ? 0 : GUTTER;
  return `<tr><td class="${gutter ? "px" : ""}" ${dirAttr(ctx)}${fillOf.attrs} style="${fillOf.style}padding:${pad}px ${gutter}px">${inner}</td></tr>`;
}

function eyebrow(p: Props, ctx: Ctx, align: string, ink: string): string {
  const text = localText(p, "eyebrow", ctx.locale);
  if (!text) return "";
  ctx.text.push(text.toUpperCase());
  const style = ctx.rtl
    ? `font-family:${arabic(ctx).body};font-size:${sz(p, "eyebrow", 13)}px;font-weight:600`
    : `font-family:${FONTS.sans};font-size:${sz(p, "eyebrow", 11)}px;font-weight:600;letter-spacing:0.18em;text-transform:uppercase`;
  return `<p style="margin:0 0 10px 0;${style};color:${ink};text-align:${align}">${inline(text, ctx, ink)}</p>`;
}

function headingHtml(text: string, ctx: Ctx, o: { size: unknown; align: string; ink: string; font?: unknown; cls?: string; level?: 1 | 2; own?: { props: Props; key: string } }): string {
  if (!text) return "";
  ctx.text.push(text);
  const px = HEADING_PX[String(o.size)] ?? 26;
  const which = o.font === "serif" || o.font === "sans" ? o.font : "heading";
  const family = font(ctx, which);
  const serif = !ctx.rtl && family === FONTS.serif;
  const weight = ctx.rtl ? arabic(ctx).headingWeight : serif ? 400 : 600;
  const base = ctx.rtl ? Math.round(px * 0.82) : px;
  const size = o.own ? sz(o.own.props, o.own.key, base) : base;
  const tag = o.level === 1 ? "h1" : "h2";
  return `<${tag}${o.cls ? ` class="${o.cls}"` : ""} style="margin:0 0 12px 0;font-family:${family};font-size:${size}px;line-height:1.2;font-weight:${weight};color:${o.ink};text-align:${o.align}${serif ? ";letter-spacing:-0.01em" : ""}">${inline(text, ctx, o.ink)}</${tag}>`;
}

function bodyStyle(ctx: Ctx, ink: string, align: string, size = 15): string {
  return `font-family:${font(ctx, "body")};font-size:${ctx.rtl ? size + 1 : size}px;line-height:${ctx.rtl ? 1.8 : 1.6};color:${ink};text-align:${align}`;
}

type ButtonSpec = { sizeOf: { props: Props; key: string }; label: string; url: unknown; fill: string; ink: string; style: unknown; shape?: unknown; fullWidth?: boolean; align: string };

function button(b: ButtonSpec, ctx: Ctx): string {
  const to = href(b.url, ctx);
  if (!b.label || !to) return "";
  ctx.text.push(`${plain(b.label, ctx)}: ${to}`);
  const label = inline(b.label, ctx, b.ink);
  if (b.style === "link") {
    const arrow = ctx.rtl ? "&larr;" : "&rarr;";
    return `<p style="margin:0;text-align:${b.align}"><a href="${esc(to)}" style="font-family:${font(ctx, "body")};font-size:${sz(b.sizeOf.props, b.sizeOf.key, 14)}px;font-weight:600;color:${b.fill};text-decoration:none;border-bottom:1px solid ${b.fill}">${label} ${arrow}</a></p>`;
  }
  const radius = b.shape === "pill" ? 999 : b.shape === "rounded" ? 6 : 0;
  const outline = b.style === "outline";
  const bg = outline ? "transparent" : b.fill;
  const ink = outline ? b.fill : b.ink;
  const type = ctx.rtl
    ? `font-family:${arabic(ctx).body};font-size:${sz(b.sizeOf.props, b.sizeOf.key, 14)}px;font-weight:600`
    : `font-family:${FONTS.sans};font-size:${sz(b.sizeOf.props, b.sizeOf.key, 12)}px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase`;
  const width = b.fullWidth ? ' width="100%"' : "";
  // `border-collapse:separate`: the email's reset collapses every table, and a
  // collapsed cell draws no rounded corners — a pill came out square.
  return `<table ${TABLE} ${dirAttr(ctx)} align="${b.align}"${width} style="margin:${b.align === "center" ? "0 auto" : "0"};border-collapse:separate"><tr><td align="center"${outline ? "" : ` bgcolor="${bg}"`} style="background:${bg};border-radius:${radius}px;border:1px solid ${b.fill}"><a href="${esc(to)}" style="display:${b.fullWidth ? "block" : "inline-block"};padding:14px 30px;${type};line-height:1.2;color:${ink};text-decoration:none;border-radius:${radius}px">${label}</a></td></tr></table>`;
}

function blockButton(props: Props, ctx: Ctx, align: string, prefix = "button"): string {
  return button(
    {
      label: localText(props, `${prefix}Label`, ctx.locale),
      sizeOf: { props, key: `${prefix}Label` },
      url: props[`${prefix}Url`],
      fill: color(props[`${prefix}Color`], ctx.settings.buttonColor),
      ink: color(props[`${prefix}TextColor`], ctx.settings.buttonTextColor),
      style: props[`${prefix}Style`] ?? "solid",
      align,
    },
    ctx,
  );
}

/** An image row's Shape, as width ÷ height; null keeps each upload's own. */
const GALLERY_RATIO: Record<string, number> = { landscape: 4 / 3, square: 1, portrait: 3 / 4 };

/** An image block's Shape, as width ÷ height; null keeps the upload's own. */
const IMAGE_RATIO: Record<string, number> = { wide: 16 / 9, panorama: 2, strip: 3 };

function img(v: unknown, alt: string, width: number, ctx: Ctx, o: { rounded?: boolean; link?: unknown; cls?: string; ratio?: number | null } = {}): string {
  const src = imageUrl(v, ctx, { width, ratio: o.ratio ?? null });
  if (!src) return "";
  const tag = `<img src="${esc(src)}" alt="${esc(alt)}" width="${width}"${o.cls ? ` class="${o.cls}"` : ""} style="display:block;width:100%;max-width:${width}px;height:auto;border:0;outline:none;text-decoration:none${o.rounded ? ";border-radius:8px" : ""}">`;
  const to = href(o.link, ctx);
  return to ? `<a href="${esc(to)}" style="text-decoration:none">${tag}</a>` : tag;
}

/** Columns side by side — on a phone too, where they narrow rather than stack. */
function columns(cells: string[], ctx: Ctx, o: { gap?: number; dividers?: string; valign?: string } = {}): string {
  const gap = o.gap ?? 20;
  const width = Math.floor(100 / cells.length);
  const start = ctx.rtl ? "right" : "left";
  const end = ctx.rtl ? "left" : "right";
  const tds = cells
    .map((cell, i) => {
      const divider = o.dividers && i > 0 ? `border-${start}:1px solid ${o.dividers};` : "";
      // Half the gap on each inner edge; the outer edges sit on the block's own margin.
      const pad = `padding-${start}:${i === 0 ? 0 : gap / 2}px;padding-${end}:${i === cells.length - 1 ? 0 : gap / 2}px`;
      return `<td width="${width}%" valign="${o.valign ?? "top"}" ${dirAttr(ctx)} style="${divider}${pad};width:${width}%">${cell}</td>`;
    })
    .join("");
  return `<table ${TABLE} ${dirAttr(ctx)} width="100%" style="table-layout:fixed;width:100%"><tr>${tds}</tr></table>`;
}

function items(props: Props, key = "items"): Props[] {
  return Array.isArray(props[key]) ? (props[key] as Props[]) : [];
}

// ── The blocks ──────────────────────────────────────────────────

type Drawer = (props: Props, ctx: Ctx) => string;

const DRAW: Record<string, Drawer> = {
  hero(p, ctx) {
    const overlay = color(p.overlayColor, "#003452");
    const strength = Number(p.overlayOpacity ?? 35) / 100;
    /*
     * The overlay is BAKED INTO THE PHOTO by the email image route. Painted
     * in CSS (a linear-gradient over the image) it reached almost no inbox:
     * Gmail drops gradient backgrounds and Outlook desktop draws no CSS
     * background at all (client, Nov 2026). An image with no media key can't
     * be baked and keeps the gradient, which the browser preview still draws.
     */
    const baked = isKeyed(p.image);
    // "Wide" is a 2:1 band — the shape of a launch mailer's header — rather
    // than a box as tall as its text and padding make it.
    const wide = p.shape === "wide";
    /*
     * "Bottom" puts the headline on the lower edge of the photo, where it
     * reads against the ground and water rather than the sky, and leaves the
     * logos at the top (client, Nov 2026). "Auto" is bottom on a wide band,
     * middle otherwise. A wide band with its words at the bottom is 4:3: at
     * 2:1 a project logo, headline and footer already fill it, leaving no
     * room between them to push the headline down into.
     */
    const position = p.textPosition === "bottom" || p.textPosition === "middle" ? p.textPosition : wide ? "bottom" : "middle";
    const ratio = wide ? (position === "bottom" ? 4 / 3 : 2) : null;
    const src = imageUrl(p.image, ctx, { width: COLUMN, tint: overlay, opacity: strength * 100, ratio });
    const ink = color(p.textColor, "#FFFFFF");
    const align = alignOf(p.align, ctx);
    const pad = wide ? 28 : ({ s: 48, m: 88, l: 140 }[String(p.height)] ?? 88);
    const bottomLogo = p.logoPosition === "bottom";
    const corners = p.logoPosition === "corners";
    const bg = !src
      ? `background:${overlay};`
      : baked
        ? `background-color:${overlay};background-image:url('${esc(src)}');background-size:cover;background-position:center;`
        : `background-color:${overlay};background-image:url('${esc(src)}');background-image:linear-gradient(${rgba(overlay, strength)},${rgba(overlay, strength)}),url('${esc(src)}');background-size:cover;background-position:center;`;
    const logo = bottomLogo ? "" : corners ? heroCorners(p, ctx) : heroLogo(p, ctx, align);
    const cta = blockButton(p, ctx, align);
    const projectLogo = projectLogoImg(p, ctx, align);
    const note = localText(p, "note", ctx.locale);
    const copy = [
      eyebrow(p, ctx, align, ink),
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: "xl", align, ink, cls: "hero-h", level: 1, own: { props: p, key: "heading" } }),
      p.subheadingStyle === "caps"
        ? capsLine(p, ctx, align, ink)
        : headingHtml(localText(p, "subheading", ctx.locale), ctx, { size: "m", align, ink, own: { props: p, key: "subheading" } }),
      pill(p, ctx, align, ink),
      localText(p, "text", ctx.locale)
        ? (ctx.text.push(plain(localText(p, "text", ctx.locale), ctx)), paragraphs(localText(p, "text", ctx.locale), ctx, bodyStyle(ctx, ink, align, sz(p, "text", 16)), ink))
        : "",
      cta ? `<div style="height:22px;line-height:22px">&nbsp;</div>${cta}` : "",
      note
        ? bottomLogo
          ? `<p style="margin:20px 0 0 0;${bodyStyle(ctx, ink, align, sz(p, "note", 10))};opacity:0.85">${inline(note, ctx, ink)}</p>`
          : `<p style="margin:28px 0 0 0;${bodyStyle(ctx, ink, align, sz(p, "note", 11))};opacity:0.85">${inline(note, ctx, ink)}</p>`
        : "",
    ].join("");
    /*
     * With Bazar's logo in the bottom corner the words sit beside it, on the
     * same line, rather than stacked above it: the headline lands at the foot
     * of the photo, level with the logo (client, Nov 2026).
     */
    const words = bottomLogo ? heroFooter(p, ctx, copy, align) : copy;
    const minHeight = ratio ? Math.round(COLUMN / ratio) : pad * 2 + 120;
    // At the bottom: two rows in a table of the band's height, the top one
    // valign=top and the bottom one valign=bottom, so the spare height falls
    // between them in every client, Outlook's VML text box included.
    const cell = (content: string, valign: string, padding: string) =>
      `<td class="px" ${dirAttr(ctx)} align="${align}" valign="${valign}" style="padding:${padding};text-align:${align}">${content}</td>`;
    // Corner logos sit above the project's own; a single logo sits under it, as before.
    const top = corners ? logo + projectLogo : projectLogo + logo;
    const inner =
      position === "bottom" && top
        ? `<table ${TABLE} ${dirAttr(ctx)} width="100%" height="${minHeight}" style="height:${minHeight}px"><tr>${cell(top, "top", `${pad}px ${GUTTER}px 0`)}</tr><tr>${cell(words, "bottom", `24px ${GUTTER}px ${pad}px`)}</tr></table>`
        : `<table ${TABLE} ${dirAttr(ctx)} width="100%"${position === "bottom" ? ` height="${minHeight}" style="height:${minHeight}px"` : ""}><tr>${cell(top + words, position === "bottom" ? "bottom" : "middle", `${pad}px ${GUTTER}px`)}</tr></table>`;
    return `<tr><td ${dirAttr(ctx)} valign="middle"${wide ? ` height="${minHeight}"` : ""}${src ? ` background="${esc(src)}"` : ""} bgcolor="${overlay}" style="${bg}padding:0${wide ? `;height:${minHeight}px` : ""}">${src ? outlookBackground(src, overlay, inner, minHeight) : inner}</td></tr>`;
  },

  logo(p, ctx) {
    const align = alignOf(p.align, ctx);
    const ink = color(p.textColor, ctx.settings.mutedColor);
    const logo = logoImg(p, ctx, align);
    const label = localText(p, "linkLabel", ctx.locale);
    const to = href(p.linkUrl, ctx);
    if (!label || !to) return row(`<div style="text-align:${align}">${logo}</div>`, p, ctx);
    ctx.text.push(`${plain(label, ctx)}: ${to}`);
    const link = `<a href="${esc(to)}" style="font-family:${font(ctx, "sans")};font-size:${sz(p, "linkLabel", 12)}px;color:${ink};text-decoration:underline">${inline(label, ctx, ink)}</a>`;
    return row(
      `<table ${TABLE} ${dirAttr(ctx)} width="100%"><tr><td valign="middle" style="text-align:${ctx.rtl ? "right" : "left"}">${logo}</td><td valign="middle" style="text-align:${ctx.rtl ? "left" : "right"}">${link}</td></tr></table>`,
      p,
      ctx,
    );
  },

  heading(p, ctx) {
    const align = alignOf(p.align, ctx);
    const ink = color(p.textColor, ctx.settings.headingColor);
    return row(
      eyebrow(p, ctx, align, color(p.textColor, ctx.settings.mutedColor)) +
        headingHtml(localText(p, "heading", ctx.locale), ctx, { size: p.size, align, ink, font: p.font }).replace("margin:0 0 12px 0", "margin:0"),
      p,
      ctx,
    );
  },

  text(p, ctx) {
    const value = localText(p, "text", ctx.locale);
    if (!value) return "";
    ctx.text.push(plain(value, ctx));
    const size = { s: 13, m: 15, l: 18 }[String(p.size)] ?? 15;
    return row(paragraphs(value, ctx, bodyStyle(ctx, color(p.textColor, ctx.settings.textColor), alignOf(p.align, ctx), size), ctx.settings.linkColor), p, ctx);
  },

  section(p, ctx) {
    const align = alignOf(p.align, ctx);
    const ink = color(p.textColor, ctx.settings.textColor);
    const value = localText(p, "text", ctx.locale);
    const head =
      eyebrow(p, ctx, align, color(p.textColor, ctx.settings.mutedColor)) +
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: p.size, align, ink: color(p.textColor, ctx.settings.headingColor) });
    if (value) ctx.text.push(plain(value, ctx));
    const cta = blockButton(p, ctx, align);
    return row(
      head +
        (value ? paragraphs(value, ctx, bodyStyle(ctx, ink, align, sz(p, "text", 15)), ctx.settings.linkColor) : "") +
        (cta ? `<div style="height:24px;line-height:24px">&nbsp;</div>${cta}` : ""),
      p,
      ctx,
    );
  },

  quote(p, ctx) {
    const align = alignOf(p.align, ctx);
    const ink = color(p.textColor, ctx.settings.headingColor);
    const quote = localText(p, "quote", ctx.locale);
    if (!quote) return "";
    const open = ctx.rtl ? "&laquo;" : "&ldquo;";
    const close = ctx.rtl ? "&raquo;" : "&rdquo;";
    ctx.text.push(`“${plain(quote, ctx)}”`);
    const portrait = imageUrl(p.portrait, ctx, { width: 56, ratio: 1 });
    const author = localText(p, "author", ctx.locale);
    const who = [author, localText(p, "role", ctx.locale)].filter(Boolean);
    if (who.length) ctx.text.push(`— ${who.join(", ")}`);
    return row(
      `<p style="margin:0 0 18px 0;font-family:${font(ctx, "heading")};font-size:${sz(p, "quote", ctx.rtl ? 20 : 24)}px;line-height:1.35;color:${ink};text-align:${align}${!ctx.rtl && ctx.settings.headingFont === "serif" ? ";font-style:italic" : ""}">${open}${inline(quote, ctx, ink)}${close}</p>` +
        (portrait
          ? `<img src="${esc(portrait)}" alt="" width="56" height="56" style="display:${align === "center" ? "block;margin:0 auto 10px" : "block;margin:0 0 10px"};width:56px;height:56px;border-radius:28px;object-fit:cover;border:0">`
          : "") +
        (who.length
          ? `<p style="margin:0;${bodyStyle(ctx, color(p.textColor, ctx.settings.mutedColor), align, sz(p, author ? "author" : "role", 13))}"><strong>${inline(who[0]!, ctx, ink)}</strong>${who[1] ? `<br><span style="font-size:${sz(p, "role", 13) + (ctx.rtl ? 1 : 0)}px">${inline(who[1], ctx, ink)}</span>` : ""}</p>`
          : ""),
      p,
      ctx,
    );
  },

  image(p, ctx) {
    const bleed = p.fullBleed === true;
    const html = img(p.image, localText(p, "alt", ctx.locale), bleed ? COLUMN : INNER, ctx, {
      rounded: p.rounded === true,
      link: p.link,
      // Cropped by the email image route, so the strip is that shape in every inbox.
      ratio: IMAGE_RATIO[String(p.shape)] ?? null,
    });
    if (!html) return "";
    const caption = localText(p, "caption", ctx.locale);
    if (caption) ctx.text.push(plain(caption, ctx));
    const cap = caption
      ? `<p class="px" style="margin:10px 0 0 0;padding:0 ${bleed ? GUTTER : 0}px;${bodyStyle(ctx, ctx.settings.mutedColor, alignOf("start", ctx), sz(p, "caption", 12))}">${inline(caption, ctx, ctx.settings.linkColor)}</p>`
      : "";
    return row(html + cap, p, ctx, { gutter: !bleed });
  },

  image_text(p, ctx) {
    const align = alignOf("start", ctx);
    const ink = color(p.textColor, ctx.settings.textColor);
    const picture = img(p.image, localText(p, "alt", ctx.locale), 250, ctx);
    const value = localText(p, "text", ctx.locale);
    const head =
      eyebrow(p, ctx, align, ctx.settings.mutedColor) +
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: "m", align, ink: color(p.textColor, ctx.settings.headingColor), own: { props: p, key: "heading" } });
    if (value) ctx.text.push(plain(value, ctx));
    const cta = blockButton(p, ctx, align);
    const words =
      head +
      (value ? paragraphs(value, ctx, bodyStyle(ctx, ink, align, sz(p, "text", 14)), ctx.settings.linkColor) : "") +
      (cta ? `<div style="height:16px;line-height:16px">&nbsp;</div>${cta}` : "");
    const cells = picture ? (p.side === "end" ? [words, picture] : [picture, words]) : [words];
    return row(columns(cells, ctx, { gap: 28, valign: "middle" }), p, ctx);
  },

  gallery(p, ctx) {
    const list = items(p).filter((i) => imageUrl(i.image));
    if (list.length === 0) return "";
    // Edge to edge: no margin, no gaps, one strip of photos across the email.
    const bleed = p.fullBleed === true;
    const gap = bleed ? 0 : 16;
    const width = Math.floor(((bleed ? COLUMN : INNER) - gap * (list.length - 1)) / list.length);
    const ratio = GALLERY_RATIO[String(p.shape)] ?? null;
    const cells = list.map((i) => {
      const caption = localText(i, "caption", ctx.locale);
      if (caption) ctx.text.push(plain(caption, ctx));
      return (
        img(i.image, localText(i, "alt", ctx.locale), width, ctx, { rounded: p.rounded === true, link: i.link, ratio }) +
        (caption ? `<p style="margin:8px 0 0 0;${bleed ? "padding:0 8px;" : ""}${bodyStyle(ctx, ctx.settings.mutedColor, alignOf("start", ctx), sz(i, "caption", 12))}">${inline(caption, ctx, ctx.settings.linkColor)}</p>` : "")
      );
    });
    return row(columns(cells, ctx, { gap }), p, ctx, { gutter: !bleed });
  },

  features(p, ctx) {
    const align = alignOf(p.align, ctx);
    const ink = color(p.textColor, ctx.settings.textColor);
    const list = items(p);
    if (list.length === 0) return "";
    const iconWidth = Math.floor(INNER / list.length) - 20;
    const cells = list.map((i) => {
      const title = localText(i, "title", ctx.locale);
      const body = localText(i, "text", ctx.locale);
      ctx.text.push([title, body].filter(Boolean).map((t) => plain(t, ctx)).join(" — "));
      const icon = imageUrl(i.icon);
      return (
        (icon ? `<div style="margin:0 0 12px 0;text-align:${align}">${img(i.icon, title, iconWidth, ctx).replace("display:block;", align === "center" ? "display:block;margin:0 auto;" : "display:block;")}</div>` : "") +
        (title ? `<p style="margin:0 0 6px 0;font-family:${font(ctx, "body")};font-size:${sz(i, "title", ctx.rtl ? 16 : 15)}px;font-weight:600;line-height:1.3;color:${color(p.textColor, ctx.settings.headingColor)};text-align:${align}">${inline(title, ctx, ink)}</p>` : "") +
        (body ? `<p style="margin:0;${bodyStyle(ctx, color(p.textColor, ctx.settings.mutedColor), align, sz(i, "text", 13))};line-height:1.45">${inline(body, ctx, ctx.settings.linkColor)}</p>` : "")
      );
    });
    return row(
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: p.size, align: "center", ink: color(p.textColor, ctx.settings.headingColor) }).replace(
        "margin:0 0 12px 0",
        "margin:0 0 20px 0",
      ) + columns(cells, ctx, { gap: 20, dividers: p.dividers === true ? color(p.textColor, ctx.settings.mutedColor) : undefined }),
      p,
      ctx,
    );
  },

  cards(p, ctx) {
    const list = items(p);
    if (list.length === 0) return "";
    const ink = color(p.textColor, ctx.settings.textColor);
    const align = alignOf("start", ctx);
    const card = color(p.cardBackground, "#FFFFFF");
    const width = Math.floor((INNER - 16 * (list.length - 1)) / list.length);
    const cells = list.map((i) => {
      const title = localText(i, "title", ctx.locale);
      const body = localText(i, "text", ctx.locale);
      ctx.text.push([title, body].filter(Boolean).map((t) => plain(t, ctx)).join(" — "));
      const link = button(
        { label: localText(i, "linkLabel", ctx.locale), sizeOf: { props: i, key: "linkLabel" }, url: i.url, fill: ctx.settings.linkColor, ink, style: "link", align },
        ctx,
      );
      return `<table ${TABLE} ${dirAttr(ctx)} width="100%" bgcolor="${card}" style="background:${card}"><tr><td>${img(i.image, title, width, ctx, { link: i.url })}</td></tr><tr><td style="padding:16px 18px 18px">${
        title ? `<p style="margin:0 0 6px 0;font-family:${font(ctx, "heading")};font-size:${sz(i, "title", ctx.rtl ? 17 : 19)}px;line-height:1.25;color:${color(p.textColor, ctx.settings.headingColor)};text-align:${align}">${inline(title, ctx, ink)}</p>` : ""
      }${body ? `<p style="margin:0 0 12px 0;${bodyStyle(ctx, ink, align, sz(i, "text", 13))}">${inline(body, ctx, ctx.settings.linkColor)}</p>` : ""}${link}</td></tr></table>`;
    });
    return row(
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: "m", align: "center", ink: color(p.textColor, ctx.settings.headingColor), own: { props: p, key: "heading" } }) +
        columns(cells, ctx, { gap: 16 }),
      p,
      ctx,
    );
  },

  stats(p, ctx) {
    const list = items(p);
    if (list.length === 0) return "";
    const valueInk = color(p.valueColor, ctx.settings.headingColor);
    const labelInk = color(p.textColor, ctx.settings.mutedColor);
    const large = p.size === "l";
    const px = ctx.rtl ? (large ? 30 : 26) : large ? 44 : 32;
    const cells = list.map((i) => {
      const value = localText(i, "value", ctx.locale);
      const label = localText(i, "label", ctx.locale);
      ctx.text.push(`${plain(value, ctx)} — ${plain(label, ctx)}`);
      return `<p style="margin:0 0 ${large ? 6 : 4}px 0;font-family:${font(ctx, "heading")};font-size:${px}px;line-height:1.1;color:${valueInk};text-align:center"><bdi>${inline(value, ctx, valueInk)}</bdi></p><p style="margin:0;${bodyStyle(ctx, labelInk, "center", sz(i, "label", large ? 13 : 12))}">${inline(label, ctx, valueInk)}</p>`;
    });
    return row(
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: "m", align: "center", ink: color(p.textColor, ctx.settings.headingColor), own: { props: p, key: "heading" } }).replace(
        "margin:0 0 12px 0",
        "margin:0 0 20px 0",
      ) + columns(cells, ctx, { gap: 12, valign: "middle", dividers: p.dividers === true ? rgba(labelInk, 0.5) : undefined }),
      p,
      ctx,
    );
  },

  tiles(p, ctx) {
    const list = items(p)
      .map((i) => ({ item: i, value: localText(i, "value", ctx.locale).trim(), label: localText(i, "label", ctx.locale).trim() }))
      .filter((t) => t.value || t.label);
    if (list.length === 0) return "";
    const n = Math.min(4, Math.max(2, Number(p.columns) || 3));
    const gap = 12;
    const width = Math.floor((INNER - gap * (n - 1)) / n);
    const ink = color(p.tileColor, color(p.textColor, ctx.settings.headingColor));
    const fill = color(p.tileFill, "");
    const strength = Number(p.tileOpacity ?? 14) / 100;
    const radius = p.shape === "square" ? 0 : 10;
    const height = list.some((t) => t.value) ? 80 : 56;
    ctx.text.push(list.map((t) => [t.value, t.label].filter(Boolean).map((v) => plain(v, ctx)).join(" ")).join(" · "));
    const label = (i: Props, t: string, alone: boolean) =>
      ctx.rtl
        ? `<p style="margin:0;font-family:${arabic(ctx).body};font-size:${sz(i, "label", alone ? 15 : 13)}px;line-height:1.35;font-weight:600;color:${ink};text-align:center">${inline(t, ctx, ink)}</p>`
        : `<p style="margin:0;font-family:${FONTS.sans};font-size:${sz(i, "label", alone ? 12 : 11)}px;line-height:1.3;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:${ink};text-align:center">${inline(t, ctx, ink)}</p>`;
    const tile = (t: { item: Props; value: string; label: string }) =>
      `<td width="${width}" height="${height}" align="center" valign="middle" style="width:${width}px;height:${height}px;padding:6px 8px;border:1px solid ${ink};border-color:${rgba(ink, 0.55)};border-radius:${radius}px;${fill && strength > 0 ? `background:${rgba(fill, strength)};` : ""}">${
        t.value
          ? `<p style="margin:0 0 2px 0;font-family:${font(ctx, "heading")};font-size:${sz(t.item, "value", ctx.rtl ? 24 : 30)}px;line-height:1;color:${ink};text-align:center"><bdi>${inline(t.value, ctx, ink)}</bdi></p>`
          : ""
      }${t.label ? label(t.item, t.label, !t.value) : ""}</td>`;
    // Each row its own centred table, so a short last row sits in the middle.
    const rows: string[] = [];
    for (let i = 0; i < list.length; i += n) {
      const cells = list.slice(i, i + n).map(tile).join(`<td width="${gap}" style="width:${gap}px;font-size:1px;line-height:1px">&nbsp;</td>`);
      // Separate borders, so each tile keeps its own rounded outline.
      rows.push(`<table ${TABLE} ${dirAttr(ctx)} align="center" style="margin:0 auto${i ? `;margin-top:${gap}px` : ""};border-collapse:separate"><tr>${cells}</tr></table>`);
    }
    return row(
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: p.size, align: "center", ink: color(p.textColor, ctx.settings.headingColor) }).replace(
        "margin:0 0 12px 0",
        "margin:0 0 22px 0",
      ) + rows.join(""),
      p,
      ctx,
    );
  },

  price(p, ctx) {
    const value = localText(p, "value", ctx.locale).trim();
    if (!value) return "";
    const ink = color(p.textColor, ctx.settings.headingColor);
    const valueInk = color(p.valueColor, ink);
    const label = localText(p, "label", ctx.locale);
    const currency = localText(p, "currency", ctx.locale).trim();
    const unit = localText(p, "unit", ctx.locale).trim();
    const note = localText(p, "note", ctx.locale);
    const px = { m: 40, l: 54, xl: 66 }[String(p.size)] ?? 54;
    const big = ctx.rtl ? Math.round(px * 0.8) : px;
    const small = Math.round(px * 0.44);
    const unitStyle = (key: string) =>
      ctx.rtl
      ? `font-family:${arabic(ctx).body};font-size:${sz(p, key, small)}px;font-weight:700`
      : `font-family:${FONTS.sans};font-size:${sz(p, key, small)}px;font-weight:700;letter-spacing:0.01em`;
    /*
     * English leads with the currency, Arabic trails with it — "AED 1.66
     * Million", "1.66 مليون درهم" — derived from the language, the way the
     * site's own prices are (lib/preferences/unit-labels.ts), not stored.
     */
    const words = ctx.rtl ? ["", [unit, currency].filter(Boolean).join(" ")] : [currency, unit];
    ctx.text.push([label ? `${plain(label, ctx)}:` : "", words[0], value, words[1]].filter(Boolean).join(" "));
    if (note) ctx.text.push(plain(note, ctx));
    const word = (w: string, key: string) => (w ? `<span style="${unitStyle(key)};color:${valueInk}">${inline(w, ctx, valueInk)}</span>` : "");
    const parts = [
      word(words[0]!, "currency"),
      `<span style="font-family:${font(ctx, "heading")};font-size:${big}px;line-height:1;color:${valueInk}"><bdi>${inline(value, ctx, valueInk)}</bdi></span>`,
      ...(!ctx.rtl
        ? [word(unit, "unit")]
        : unit && currency && p.unit_size !== p.currency_size
          ? [word(unit, "unit"), word(currency, "currency")]
          : [word(words[1]!, unit ? "unit" : "currency")]),
    ].filter(Boolean);
    return row(
      (label
        ? `<p style="margin:0 0 6px 0;font-family:${font(ctx, "heading")};font-size:${sz(p, "label", ctx.rtl ? 24 : 30)}px;line-height:1.2;${ctx.rtl ? `font-weight:${arabic(ctx).headingWeight};` : ""}color:${ink};text-align:center">${inline(label, ctx, ink)}</p>`
        : "") +
        `<p style="margin:0;line-height:1.15;text-align:center">${parts.join("&nbsp;")}</p>` +
        (note ? `<p style="margin:8px 0 0 0;${bodyStyle(ctx, color(p.textColor, ctx.settings.mutedColor), "center", sz(p, "note", 12))}">${inline(note, ctx, ink)}</p>` : ""),
      p,
      ctx,
    );
  },

  amenities(p, ctx) {
    const ink = color(p.textColor, ctx.settings.textColor);
    const iconInk = color(p.iconColor, ink);
    const size = Math.min(64, Math.max(24, Number(p.iconSize) || 34));
    const n = Math.min(6, Math.max(3, Number(p.columns) || 6));
    const list = items(p)
      .map((i) => {
        const icon = amenityIcon(i.icon);
        // A blank name is the icon's own; an Arabic edition with no Arabic
        // written reads the icon's Arabic when the English is the icon's too.
        const en = localText(i, "label", "en").trim();
        let name = localText(i, "label", ctx.locale).trim();
        if (icon && (!name || (ctx.rtl && name === en && en === icon.label))) name = ctx.rtl ? icon.label_ar : icon.label;
        const own = imageUrl(i.image, ctx, { width: size, ratio: 1 });
        const src = own || (icon ? amenityIconUrl(ctx.siteUrl, icon.id, iconInk) : "");
        return { item: i, name, src };
      })
      .filter((a) => a.name || a.src);
    if (list.length === 0) return "";
    const heading = localText(p, "heading", ctx.locale);
    const intro = localText(p, "intro", ctx.locale);
    const group = localText(p, "group", ctx.locale);
    if (intro) ctx.text.push(plain(intro, ctx));
    if (group) ctx.text.push(ctx.rtl ? group : group.toUpperCase());
    ctx.text.push(list.map((a) => plain(a.name, ctx)).filter(Boolean).join(" · "));
    const cell = Math.floor(INNER / n);
    const tile = (a: { item: Props; name: string; src: string }) =>
      `<td width="${cell}" valign="top" align="center" style="width:${cell}px;padding:0 4px">${
        a.src
          ? `<img src="${esc(a.src)}" alt="" width="${size}" height="${size}" style="display:block;margin:0 auto 8px;width:${size}px;height:${size}px;border:0;outline:none;text-decoration:none">`
          : ""
      }${a.name ? `<p style="margin:0;${bodyStyle(ctx, ink, "center", sz(a.item, "label", 11))};line-height:1.3">${inline(a.name, ctx, ink)}</p>` : ""}</td>`;
    const rows: string[] = [];
    for (let i = 0; i < list.length; i += n) {
      rows.push(
        `<table ${TABLE} ${dirAttr(ctx)} align="center" style="margin:0 auto${i ? ";margin-top:18px" : ""}"><tr>${list.slice(i, i + n).map(tile).join("")}</tr></table>`,
      );
    }
    const groupLine = group
      ? `<p style="margin:0 0 16px 0;${
          ctx.rtl
            ? `font-family:${arabic(ctx).body};font-size:${sz(p, "group", 14)}px;font-weight:700`
            : `font-family:${FONTS.sans};font-size:${sz(p, "group", 12)}px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase`
        };line-height:1.3;color:${color(p.textColor, ctx.settings.headingColor)};text-align:center">${inline(group, ctx, ink)}</p>`
      : "";
    return row(
      headingHtml(heading, ctx, { size: p.size, align: "center", ink: color(p.textColor, ctx.settings.headingColor) }) +
        (intro ? paragraphs(intro, ctx, bodyStyle(ctx, ink, "center", sz(p, "intro", 14)), ink) + '<div style="height:18px;line-height:18px">&nbsp;</div>' : "") +
        groupLine +
        rows.join(""),
      p,
      ctx,
    );
  },

  chips(p, ctx) {
    const align = alignOf(p.align, ctx);
    const chip = color(p.chipColor, ctx.settings.textColor);
    const chipFill = color(p.chipFill, "");
    const radius = p.shape === "pill" ? 999 : p.shape === "rounded" ? 6 : 0;
    const intro = localText(p, "intro", ctx.locale);
    const tags = items(p)
      .map((i) => ({ item: i, label: localText(i, "label", ctx.locale) }))
      .filter((t) => t.label);
    const labels = tags.map((t) => t.label);
    if (intro) ctx.text.push(plain(intro, ctx));
    if (labels.length) ctx.text.push(labels.map((l) => plain(l, ctx)).join(" · "));
    const pills = tags
      .map(
        ({ item, label: l }) =>
          `<span style="display:inline-block;margin:4px;padding:6px 14px;border:1px solid ${chip};border-radius:${radius}px;${chipFill ? `background:${chipFill};` : ""}font-family:${font(ctx, "body")};font-size:${sz(item, "label", 13)}px;line-height:1.3;color:${chip}">${inline(l, ctx, chip)}</span>`,
      )
      .join("");
    return row(
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: p.size, align, ink: color(p.textColor, ctx.settings.headingColor) }) +
        (intro ? paragraphs(intro, ctx, bodyStyle(ctx, color(p.textColor, ctx.settings.textColor), align, sz(p, "intro", 15)), ctx.settings.linkColor) + '<div style="height:10px;line-height:10px">&nbsp;</div>' : "") +
        `<div style="text-align:${align}">${pills}</div>`,
      p,
      ctx,
    );
  },

  list(p, ctx) {
    const align = alignOf(p.align, ctx);
    const ink = color(p.textColor, ctx.settings.textColor);
    const rule = color(p.textColor, ctx.settings.mutedColor);
    const rowsIn = items(p)
      .map((i) => ({ item: i, value: localText(i, "text", ctx.locale) }))
      .filter((r) => r.value);
    const entries = rowsIn.map((r) => r.value);
    if (entries.length === 0) return "";
    const intro = localText(p, "intro", ctx.locale);
    if (intro) ctx.text.push(plain(intro, ctx));
    for (const e of entries) ctx.text.push(`• ${plain(e, ctx)}`);
    const marker = { dot: "&bull;", check: "&#10003;", dash: "&ndash;", rule: "" }[String(p.marker)] ?? "";
    const start = ctx.rtl ? "right" : "left";
    const line = ({ item, value: e }: { item: Props; value: string }) =>
      `<tr><td ${dirAttr(ctx)} style="padding:7px 0;${p.marker === "rule" ? `border-bottom:1px solid ${rgba(rule, 0.35)};` : ""}${bodyStyle(ctx, ink, start, sz(item, "text", 14))}">${marker ? `<span style="color:${ctx.settings.linkColor};padding-${ctx.rtl ? "left" : "right"}:8px">${marker}</span>` : ""}${inline(e, ctx, ctx.settings.linkColor)}</td></tr>`;
    const two = p.columns === "2" && entries.length > 1;
    const half = Math.ceil(entries.length / 2);
    const lists = two ? [rowsIn.slice(0, half), rowsIn.slice(half)] : [rowsIn];
    const tables = lists.map((l) => `<table ${TABLE} ${dirAttr(ctx)} width="100%">${l.map(line).join("")}</table>`);
    return row(
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: p.size, align, ink: color(p.textColor, ctx.settings.headingColor) }) +
        (intro ? paragraphs(intro, ctx, bodyStyle(ctx, ink, align, sz(p, "intro", 15)), ctx.settings.linkColor) + '<div style="height:12px;line-height:12px">&nbsp;</div>' : "") +
        (two ? columns(tables, ctx, { gap: 32 }) : tables[0]),
      p,
      ctx,
    );
  },

  key_values(p, ctx) {
    const ink = color(p.textColor, ctx.settings.textColor);
    const rule = color(p.textColor, ctx.settings.mutedColor);
    const lines = items(p)
      .map((i) => [localText(i, "label", ctx.locale), localText(i, "value", ctx.locale), i] as const)
      .filter(([l, v]) => l || v);
    if (lines.length === 0) return "";
    for (const [l, v] of lines) ctx.text.push(`${plain(l, ctx)}: ${plain(v, ctx)}`);
    const start = ctx.rtl ? "right" : "left";
    const end = ctx.rtl ? "left" : "right";
    const border = p.rules === true ? `border-bottom:1px solid ${rgba(rule, 0.35)};` : "";
    const body = lines
      .map(
        ([l, v, i]) =>
          `<tr><td ${dirAttr(ctx)} valign="top" style="padding:8px 12px 8px 0;${border}${bodyStyle(ctx, ink, start, sz(i, "label", 14))}">${inline(l, ctx, ink)}</td><td ${dirAttr(ctx)} valign="top" style="padding:8px 0;${border}${bodyStyle(ctx, ink, end, sz(i, "value", 14))}${p.boldValues === true ? ";font-weight:600" : ""}"><bdi>${inline(v, ctx, ctx.settings.linkColor)}</bdi></td></tr>`,
      )
      .join("");
    return row(
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: p.size, align: "center", ink: color(p.textColor, ctx.settings.headingColor) }) +
        `<table ${TABLE} ${dirAttr(ctx)} width="100%">${body}</table>`,
      p,
      ctx,
    );
  },

  person(p, ctx) {
    const ink = color(p.textColor, ctx.settings.textColor);
    const align = alignOf("start", ctx);
    const photo = imageUrl(p.photo, ctx, { width: 96, ratio: 1 });
    const name = localText(p, "name", ctx.locale);
    const role = localText(p, "role", ctx.locale);
    const said = localText(p, "text", ctx.locale);
    ctx.text.push([name, role].filter(Boolean).join(", "));
    if (said) ctx.text.push(plain(said, ctx));
    const contact = [
      ["phone", str(p, "phone"), (v: string) => `tel:${v.replace(/[^+\d]/g, "")}`],
      ["whatsapp", str(p, "whatsapp"), (v: string) => `https://wa.me/${v.replace(/[^\d]/g, "")}`],
      ["email", str(p, "email"), (v: string) => `mailto:${v}`],
    ] as const;
    const links = contact
      .filter(([, v]) => v.trim())
      .map(([icon, v, to]) => {
        ctx.text.push(v);
        return `<a href="${esc(to(v.trim()))}" style="display:inline-block;margin-${ctx.rtl ? "left" : "right"}:14px;font-family:${font(ctx, "sans")};font-size:${sz(p, icon, 13)}px;color:${ctx.settings.linkColor};text-decoration:none"><img src="${esc(`${ctx.siteUrl}/email/social/${icon}-${iconTone(ink)}.png`)}" alt="" width="14" height="14" style="display:inline-block;vertical-align:middle;width:14px;height:14px;border:0;margin-${ctx.rtl ? "left" : "right"}:5px"><bdi>${esc(v.trim())}</bdi></a>`;
      })
      .join("");
    const words =
      `<p style="margin:0 0 2px 0;font-family:${font(ctx, "heading")};font-size:${sz(p, "name", ctx.rtl ? 18 : 22)}px;line-height:1.2;color:${color(p.textColor, ctx.settings.headingColor)};text-align:${align}">${inline(name, ctx, ink)}</p>` +
      (role ? `<p style="margin:0 0 10px 0;${bodyStyle(ctx, ctx.settings.mutedColor, align, sz(p, "role", 13))}">${inline(role, ctx, ink)}</p>` : "") +
      (said ? paragraphs(said, ctx, bodyStyle(ctx, ink, align, sz(p, "text", 14)), ctx.settings.linkColor) : "") +
      (links ? `<p style="margin:10px 0 0 0">${links}</p>` : "");
    const pic = photo
      ? `<img src="${esc(photo)}" alt="${esc(name)}" width="96" height="96" style="display:block;width:96px;height:96px;border-radius:48px;object-fit:cover;border:0">`
      : "";
    return row(
      pic
        ? `<table ${TABLE} ${dirAttr(ctx)} width="100%"><tr><td width="116" valign="top" style="width:116px">${pic}</td><td valign="top">${words}</td></tr></table>`
        : words,
      p,
      ctx,
    );
  },

  button(p, ctx) {
    const html = button(
      {
        label: localText(p, "label", ctx.locale),
        sizeOf: { props: p, key: "label" },
        url: p.url,
        fill: color(p.buttonColor, ctx.settings.buttonColor),
        ink: color(p.buttonTextColor, ctx.settings.buttonTextColor),
        style: p.buttonStyle,
        shape: p.shape,
        fullWidth: p.fullWidth === true,
        align: alignOf(p.align, ctx),
      },
      ctx,
    );
    return html ? row(html, p, ctx) : "";
  },

  cta_band(p, ctx) {
    const align = alignOf(p.align, ctx);
    const ink = color(p.textColor, "#FFFFFF");
    const value = localText(p, "text", ctx.locale);
    const head =
      eyebrow(p, ctx, align, ink) +
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: p.size, align, ink });
    if (value) ctx.text.push(plain(value, ctx));
    const first = blockButton(p, ctx, align, "primary");
    const second = blockButton(p, ctx, align, "secondary");
    return row(
      head +
        (value ? paragraphs(value, ctx, bodyStyle(ctx, ink, align, sz(p, "text", 15)), ink) : "") +
        (first ? `<div style="height:22px;line-height:22px">&nbsp;</div>${first}` : "") +
        (second ? `<div style="height:12px;line-height:12px">&nbsp;</div>${second}` : ""),
      { ...p, background: color(p.background, "#003452") },
      ctx,
    );
  },

  records(p, ctx) {
    const records = p.records as EmailFeatureBlock | null;
    const drawn = records && ctx.features ? ctx.features(records) : null;
    if (!drawn) return "";
    const intro = localText(p, "intro", ctx.locale);
    if (intro) ctx.text.push(plain(intro, ctx));
    ctx.text.push(drawn.text);
    return row(
      headingHtml(localText(p, "heading", ctx.locale), ctx, { size: p.size, align: "center", ink: ctx.settings.headingColor }) +
        (intro ? paragraphs(intro, ctx, bodyStyle(ctx, ctx.settings.textColor, "center", sz(p, "intro", 15)), ctx.settings.linkColor) + '<div style="height:12px;line-height:12px">&nbsp;</div>' : "") +
        drawn.html,
      p,
      ctx,
    );
  },

  social(p, ctx) {
    const align = alignOf(p.align, ctx);
    const tone = p.tone === "light" ? "light" : "dark";
    const known = new Set<string>(SOCIAL_NETWORKS.map(([n]) => n));
    const icons = items(p)
      .map((i) => {
        const network = typeof i.network === "string" && known.has(i.network) ? i.network : "website";
        const to = href(i.url, ctx);
        if (!to) return "";
        const name = SOCIAL_NETWORKS.find(([n]) => n === network)?.[1] ?? network;
        ctx.text.push(`${name}: ${to}`);
        return `<a href="${esc(to)}" style="display:inline-block;margin:0 8px;text-decoration:none"><img src="${esc(`${ctx.siteUrl}/email/social/${network}-${tone}.png`)}" alt="${esc(name)}" width="24" height="24" style="display:block;width:24px;height:24px;border:0"></a>`;
      })
      .filter(Boolean)
      .join("");
    return icons ? row(`<div style="text-align:${align}">${icons}</div>`, p, ctx) : "";
  },

  contact(p, ctx) {
    const align = alignOf(p.align, ctx);
    const ink = color(p.textColor, ctx.settings.mutedColor);
    const lines: string[] = [];
    const company = localText(p, "company", ctx.locale);
    if (company) {
      ctx.text.push(company);
      lines.push(`<p style="margin:0 0 6px 0;font-family:${font(ctx, "body")};font-size:${sz(p, "company", 14)}px;font-weight:600;color:${color(p.textColor, ctx.settings.textColor)};text-align:${align}">${inline(company, ctx, ink)}</p>`);
    }
    const address = localText(p, "address", ctx.locale);
    if (address) {
      ctx.text.push(plain(address, ctx));
      lines.push(`<p style="margin:0 0 8px 0;${bodyStyle(ctx, ink, align, sz(p, "address", 12))}">${inline(address, ctx, ink)}</p>`);
    }
    const reach = (
      [
        ["phone", str(p, "phone"), (v: string) => `tel:${v.replace(/[^+\d]/g, "")}`],
        ["whatsapp", str(p, "whatsapp"), (v: string) => `https://wa.me/${v.replace(/[^\d]/g, "")}`],
        ["email", str(p, "email"), (v: string) => `mailto:${v}`],
      ] as const
    )
      .filter(([, v]) => v.trim())
      .map(([icon, v, to]) => {
        ctx.text.push(v.trim());
        return `<a href="${esc(to(v.trim()))}" style="display:inline-block;margin:0 9px;font-family:${font(ctx, "sans")};font-size:${sz(p, icon, 12)}px;color:${ink};text-decoration:none"><img src="${esc(`${ctx.siteUrl}/email/social/${icon}-${iconTone(ink)}.png`)}" alt="" width="13" height="13" style="display:inline-block;vertical-align:middle;width:13px;height:13px;border:0;margin-${ctx.rtl ? "left" : "right"}:5px;opacity:0.7"><bdi>${esc(v.trim())}</bdi></a>`;
      });
    if (reach.length) lines.push(`<p style="margin:0 0 8px 0;text-align:${align}">${reach.join("")}</p>`);
    const links = items(p, "links")
      .map((l) => {
        const label = localText(l, "label", ctx.locale);
        const to = href(l.url, ctx);
        if (!label || !to) return "";
        ctx.text.push(`${plain(label, ctx)}: ${to}`);
        return `<a href="${esc(to)}" style="display:inline-block;margin:0 9px;font-family:${font(ctx, "sans")};font-size:${sz(l, "label", 12)}px;color:${ink};text-decoration:underline">${inline(label, ctx, ink)}</a>`;
      })
      .filter(Boolean);
    if (links.length) lines.push(`<p style="margin:0 0 8px 0;text-align:${align}">${links.join("")}</p>`);
    const legal = localText(p, "legal", ctx.locale);
    if (legal) {
      ctx.text.push(plain(legal, ctx));
      lines.push(`<p style="margin:0;${bodyStyle(ctx, ink, align, sz(p, "legal", 11))}">${inline(legal, ctx, ink)}</p>`);
    }
    return lines.length ? row(lines.join(""), p, ctx) : "";
  },

  divider(p, ctx) {
    const line = color(p.color, ctx.settings.mutedColor);
    const width = Number(p.width ?? 100);
    return row(
      `<table ${TABLE} width="${width}%" align="center" style="margin:0 auto"><tr><td height="1" style="height:1px;line-height:1px;font-size:1px;background:${rgba(line, 0.45)}">&nbsp;</td></tr></table>`,
      p,
      ctx,
    );
  },

  spacer(p, ctx) {
    const fillOf = boxFill(p, ctx);
    const h = Number(p.height ?? 32);
    return `<tr><td height="${h}"${fillOf.attrs} style="height:${h}px;line-height:${h}px;font-size:1px;${fillOf.style}">&nbsp;</td></tr>`;
  },
};

function logoSrc(p: Props, ctx: Ctx): { src: string; alt: string } | null {
  if (p.logo === "none") return null;
  if (p.logo === "custom") {
    const src = imageUrl(p.logoImage, ctx, { width: Number(p.logoWidth ?? 110) });
    return src ? { src, alt: ctx.brand.logoAlt } : null;
  }
  if (p.logo === "white") return { src: `${ctx.siteUrl}/email/bazar-logo-white.png`, alt: ctx.brand.logoAlt };
  // The logo Email design holds, when it is a logo; Bazar's own otherwise.
  const brandLogo = ctx.brand.headerStyle === "logo" ? emailLogoUrl(ctx.brand) : null;
  return { src: brandLogo || `${ctx.siteUrl}/email/bazar-logo.png`, alt: ctx.brand.logoAlt };
}

function logoImg(p: Props, ctx: Ctx, align: string): string {
  const logo = logoSrc(p, ctx);
  if (!logo) return "";
  const width = Number(p.logoWidth ?? 110);
  const margin = align === "center" ? "0 auto" : align === "right" ? "0 0 0 auto" : "0";
  return `<img src="${esc(logo.src)}" alt="${esc(logo.alt)}" width="${width}" style="display:block;margin:${margin};width:${width}px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none">`;
}

/** The development's own logo, at the top of a hero. */
function projectLogoImg(p: Props, ctx: Ctx, align: string): string {
  const width = Number(p.projectLogoWidth ?? 220);
  const src = imageUrl(p.projectLogo, ctx, { width });
  if (!src) return "";
  const margin = align === "center" ? "0 auto" : align === "right" ? "0 0 0 auto" : "0";
  return `<div style="margin:0 0 22px 0"><img src="${esc(src)}" alt="${esc(localText(p, "subheading", ctx.locale) || "")}" width="${width}" style="display:block;margin:${margin};width:${width}px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></div>`;
}

/**
 * A hero's bottom row when its logo sits in the corner: the logo at the
 * start, the words in the middle, an equal empty cell at the end so the words
 * are centred on the column rather than on what is left of it. All three sit
 * on the bottom edge, so the headline's last line is level with the logo.
 */
function heroFooter(p: Props, ctx: Ctx, words: string, align: string): string {
  const start = ctx.rtl ? "right" : "left";
  const logo = logoImg(p, ctx, start);
  if (!logo) return words;
  const width = Number(p.logoWidth ?? 110);
  return `<table ${TABLE} ${dirAttr(ctx)} width="100%"><tr><td width="${width}" valign="bottom" style="width:${width}px;text-align:${start}">${logo}</td><td valign="bottom" align="${align}" style="text-align:${align};padding:0 12px">${words}</td><td width="${width}" style="width:${width}px">&nbsp;</td></tr></table>`;
}

function heroLogo(p: Props, ctx: Ctx, align: string): string {
  const logo = logoImg(p, ctx, align);
  return logo ? `<div style="margin:0 0 36px 0">${logo}</div>` : "";
}

/**
 * A hero's top row with a logo in each corner: Bazar's at the start, the
 * partner's (the developer's) at the end — the way a launch mailer is signed
 * by both. Either can be missing; the other stays in its corner.
 */
function heroCorners(p: Props, ctx: Ctx): string {
  const start = ctx.rtl ? "right" : "left";
  const end = ctx.rtl ? "left" : "right";
  const ours = logoImg(p, ctx, start);
  const width = Number(p.partnerLogoWidth ?? 90);
  const src = imageUrl(p.partnerLogo, ctx, { width });
  const theirs = src
    ? `<img src="${esc(src)}" alt="${esc((p.partnerLogo as ImageValue | null)?.alt ?? "")}" width="${width}" style="display:block;margin:${ctx.rtl ? "0 auto 0 0" : "0 0 0 auto"};width:${width}px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none">`
    : "";
  if (!ours && !theirs) return "";
  return `<table ${TABLE} ${dirAttr(ctx)} width="100%" style="margin:0 0 28px 0"><tr><td valign="top" style="text-align:${start}">${ours}</td><td valign="top" style="text-align:${end}">${theirs}</td></tr></table>`;
}

/** A line in spaced capitals — a hero's second headline in that style. Arabic is never spaced or capitalised. */
function capsLine(p: Props, ctx: Ctx, align: string, ink: string): string {
  const text = localText(p, "subheading", ctx.locale);
  if (!text) return "";
  ctx.text.push(text);
  if (ctx.rtl) return `<p style="margin:0 0 14px 0;font-family:${arabic(ctx).heading};font-size:${sz(p, "subheading", 18)}px;line-height:1.4;font-weight:${arabic(ctx).headingWeight};color:${ink};text-align:${align}">${inline(text, ctx, ink)}</p>`;
  return `<p style="margin:0 0 14px 0;font-family:${FONTS.serif};font-size:${sz(p, "subheading", 20)}px;line-height:1.3;letter-spacing:0.06em;text-transform:uppercase;color:${ink};text-align:${align}">${inline(text, ctx, ink)}</p>`;
}

/** A short line in an outlined pill — a hero's tag. */
function pill(p: Props, ctx: Ctx, align: string, ink: string): string {
  const text = localText(p, "tag", ctx.locale);
  if (!text) return "";
  ctx.text.push(text);
  const type = ctx.rtl
    ? `font-family:${arabic(ctx).body};font-size:${sz(p, "tag", 13)}px;font-weight:600`
    : `font-family:${FONTS.sans};font-size:${sz(p, "tag", 11)}px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase`;
  return `<p style="margin:4px 0 0 0;text-align:${align}"><span style="display:inline-block;padding:5px 16px;border:1px solid ${ink};border-radius:999px;${type};line-height:1.3;color:${ink}">${inline(text, ctx, ink)}</span></p>`;
}

/** One block's row, or "" when it has nothing to show. A block that throws is left out rather than costing the email. */
export function renderBlock(block: Block, ctx: Ctx): string {
  const draw = DRAW[block.type];
  if (!draw) return "";
  try {
    return draw(block.props, ctx);
  } catch (error) {
    console.warn(`[newsletter] block ${block.type} failed to render:`, error instanceof Error ? error.message : error);
    return "";
  }
}

const BASE_STYLE = `body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic}table{border-collapse:collapse}a{text-decoration:none}`;

/**
 * The <style> elements: the resets and the phone sizes, then the colour
 * locks on their own. Two elements, because Gmail drops a whole <style>
 * element over one rule it can't parse, and the locks use selectors it
 * doesn't support — in one element they would cost Gmail the phone sizes.
 */
function styleSheets(phone: string, locks: string): string {
  return `<style>${BASE_STYLE}${phone}</style><style>:root{color-scheme:light only;supported-color-schemes:light only}${locks}</style>`;
}

/** Adds classes to a start tag's attributes, keeping any it already has. */
function withClasses(attrs: string, add: string[]): string {
  return /\sclass="([^"]*)"/i.test(attrs)
    ? attrs.replace(/\sclass="([^"]*)"/i, (_m, cls: string) => ` class="${`${cls} ${add.join(" ")}`.trim()}"`)
    : `${attrs} class="${add.join(" ")}"`;
}

const START_TAG = /<([a-z][a-z0-9]*)(\s[^<>]*?)(\/?)>/gi;

/*
 * On a phone the email is the desktop email, smaller (client, Nov 2026): a
 * line that fits on one line at 600px fits on one line on the phone, so no
 * title or sentence breaks in a new place and no block grows taller. Letting
 * the text keep its size and reflow broke one-line titles into two and left
 * gaps the desktop design doesn't have.
 *
 * So every pixel size in the email — type, line heights, padding, margins,
 * fixed widths and heights, corner radii — is scaled by the same factor, the
 * phone's width over 600. Email has no reliable `vw` or `zoom` (Gmail drops
 * both), so the factor comes in steps: one media query per common phone
 * width, each scaling by that width's lower bound, so the text is never
 * proportionally wider than on the desktop and never wraps more. The column
 * itself stays 100% wide, so the email fills the screen. Each distinct
 * property and value gets one short class, and one rule per step.
 *
 * An inbox without media queries shows the desktop sizes in a fluid column.
 */
const PHONE_STEPS: readonly [maxWidth: number, factor: number][] = [
  [599, 540 / 600],
  [539, 480 / 600],
  [479, 428 / 600],
  [427, 414 / 600],
  [413, 390 / 600],
  [389, 375 / 600],
  [374, 360 / 600],
  [359, 320 / 600],
];

const SCALED = /(?:^|;)\s*(font-size|line-height|letter-spacing|padding(?:-top|-right|-bottom|-left)?|margin(?:-top|-right|-bottom|-left)?|width|height|min-height|border-radius)\s*:\s*([^;]*\dpx[^;]*)/gi;

function scalePx(value: string, factor: number): string {
  return value.replace(/(\d*\.?\d+)px/g, (_m, n: string) => `${Math.round(Number(n) * factor * 10) / 10}px`);
}

export function scaleForPhones(html: string): { html: string; css: string } {
  const ids = new Map<string, { cls: string; prop: string; value: string }>();
  const out = html.replace(START_TAG, (tag, name: string, attrs: string, slash: string) => {
    const style = /\sstyle="([^"]*)"/i.exec(attrs)?.[1];
    if (!style) return tag;
    const add: string[] = [];
    for (const [, rawProp, rawValue] of style.matchAll(SCALED)) {
      const prop = rawProp!.toLowerCase();
      const value = rawValue!.trim();
      const key = `${prop}:${value}`;
      let entry = ids.get(key);
      if (!entry) {
        entry = { cls: `z${ids.size.toString(36)}`, prop, value };
        ids.set(key, entry);
      }
      if (!add.includes(entry.cls)) add.push(entry.cls);
    }
    return add.length ? `<${name}${withClasses(attrs, add)}${slash}>` : tag;
  });
  if (!ids.size) return { html: out, css: "" };
  const css = PHONE_STEPS.map(
    ([max, factor]) =>
      `@media only screen and (max-width:${max}px){${[...ids.values()].map((e) => `.${e.cls}{${e.prop}:${scalePx(e.value, factor)}!important}`).join("")}}`,
  ).join("\n");
  return { html: out, css: `\n${css}` };
}

/*
 * Dark mode. The email is designed in its own colours, and a phone in dark
 * mode should not repaint it (client, Nov 2026). Three layers, because each
 * client listens to a different one:
 *
 * - `color-scheme: light only` (the meta tags and :root) — Apple Mail and
 *   iOS Mail leave the email as designed.
 * - Outlook.com and Outlook's apps rewrite every colour and record the
 *   original in `data-ogsc` (text) / `data-ogsb` (background). Every element
 *   with a colour gets a class naming it, and a rule under those attributes
 *   puts the original back.
 * - Clients that honour `prefers-color-scheme` (Outlook for Mac, some
 *   Android mail apps) get the same rules in a dark-scheme media query, so
 *   the "dark version" they ask for is the light one.
 *
 * Gmail's apps can't be told: they ignore all three and invert by their own
 * rules. Photographs — the hero, the image strips — are never inverted
 * anywhere, which is why the hero survives every client.
 */
export function lockColours(html: string): { html: string; css: string } {
  const inks = new Set<string>();
  const fills = new Set<string>();
  const out = html.replace(START_TAG, (tag, name: string, attrs: string, slash: string) => {
    const style = /\sstyle="([^"]*)"/i.exec(attrs)?.[1] ?? "";
    const ink = /(?:^|;)\s*color:\s*(#[0-9a-f]{6})\b/i.exec(style)?.[1];
    const fill = /(?:^|;)\s*background(?:-color)?:\s*(#[0-9a-f]{6})\b/i.exec(style)?.[1] ?? /\sbgcolor="(#[0-9a-f]{6})"/i.exec(attrs)?.[1];
    if (!ink && !fill) return tag;
    const add: string[] = [];
    if (ink) {
      const hex = ink.slice(1).toLowerCase();
      inks.add(hex);
      add.push(`dk-c${hex}`);
    }
    if (fill) {
      const hex = fill.slice(1).toLowerCase();
      fills.add(hex);
      add.push(`dk-b${hex}`);
    }
    return `<${name}${withClasses(attrs, add)}${slash}>`;
  });
  const inkRules = [...inks].sort().map((h) => [`.dk-c${h}`, `color:#${h}!important`] as const);
  const fillRules = [...fills].sort().map((h) => [`.dk-b${h}`, `background-color:#${h}!important`] as const);
  const outlook = [
    ...inkRules.map(([sel, css]) => `[data-ogsc] ${sel},${sel}[data-ogsc]{${css}}`),
    ...fillRules.map(([sel, css]) => `[data-ogsb] ${sel},${sel}[data-ogsb]{${css}}`),
  ].join("");
  const scheme = [...inkRules, ...fillRules].map(([sel, css]) => `${sel}{${css}}`).join("");
  return { html: out, css: outlook + (scheme ? `@media (prefers-color-scheme:dark){${scheme}}` : "") };
}

/** The whole email for one edition. */
export function renderDesign(raw: Design | unknown, opts: DesignRenderContext): RenderedDesign {
  const design = normaliseDesign(raw);
  const ctx: Ctx = { ...opts, settings: design.settings, rtl: opts.locale === "ar", text: [] };
  const s = design.settings;
  const dir = ctx.rtl ? "rtl" : "ltr";
  const rows: string[] = [];
  for (const block of design.blocks) {
    const before = ctx.text.length;
    const html = renderBlock(block, ctx);
    if (html) rows.push(html);
    if (ctx.text.length > before) ctx.text.push("");
  }
  rows.push(
    `<tr><td class="px" ${dirAttr(ctx)} style="padding:20px ${GUTTER}px 28px;border-top:1px solid ${rgba(s.mutedColor, 0.25)};font-family:${font(ctx, "sans")};font-size:11px;line-height:1.6;color:${s.mutedColor};text-align:center">${opts.footer.html.replace(/<a /g, `<a style="color:${s.mutedColor};text-decoration:underline" `)}</td></tr>`,
  );
  // A photograph opening the email runs to its top edge: the page colour above
  // it read as a stray band over the hero (client, Nov 2026).
  const heroFirst = design.blocks.find((b) => DRAW[b.type])?.type === "hero";
  const fonts = ctx.rtl
    ? arabic(ctx).head
    : '<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet">';
  // The VML namespaces and 96 dpi let Outlook for Windows draw the hero's photo.
  /*
   * The column is fluid — 100% wide up to 600px — rather than a fixed 600px
   * that a media query narrows. A Gmail app reading a non-Google account
   * ignores media queries; handed a fixed 600px it shrank the whole email
   * to fit and left a white margin round it (client, Nov 2026). Outlook for
   * Windows can't do max-width, so it gets a fixed 600px table of its own.
   */
  const drawn = scaleForPhones(`<body dir="${dir}" style="margin:0;padding:0;background:${s.pageBackground};color:${s.textColor};direction:${dir};width:100%">
<table ${TABLE} dir="${dir}" width="100%" bgcolor="${s.pageBackground}" style="width:100%;background:${s.pageBackground}"><tr><td align="center" style="padding:${heroFirst ? 0 : 24}px 0 24px">
<!--[if mso]><table ${TABLE} width="${COLUMN}" align="center"><tr><td><![endif]-->
<table ${TABLE} dir="${dir}" align="center" width="100%" bgcolor="${s.contentBackground}" style="width:100%;max-width:${COLUMN}px;margin:0 auto;background:${s.contentBackground};direction:${dir};text-align:${ctx.rtl ? "right" : "left"}">
${rows.join("\n")}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>`);
  const body = lockColours(drawn.html);
  const html = `<!doctype html><html dir="${dir}" lang="${opts.locale}" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><!--[if gte mso 9]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]--><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(opts.subject)}</title>${fonts}${styleSheets(drawn.css, body.css)}</head>
${body.html}</html>`;
  const text = [...ctx.text, opts.footer.text]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { html, text: `${text}\n` };
}
