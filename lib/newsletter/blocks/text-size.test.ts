import { describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_BRAND } from "@/lib/content-assets/email-brand";
import { BLOCKS } from "./catalogue";
import { emptyDesign, newBlock, normaliseDesign } from "./document";
import { renderDesign, type DesignRenderContext } from "./render";
import type { BlockDef, FieldDef, Props } from "./types";

const ctx: DesignRenderContext = {
  locale: "en",
  brand: DEFAULT_EMAIL_BRAND,
  siteUrl: "https://example.com",
  values: {},
  subject: "Sizes",
  features: () => ({ html: "<p>cards</p>", text: "cards" }),
  footer: { html: "", text: "" },
};

/** Every text filled and every link set, so each field has something to draw. */
function filled(fields: FieldDef[]): Props {
  const out: Props = {};
  for (const f of fields) {
    if (f.kind === "text" || f.kind === "textarea") out[f.key] = `${f.key} words`;
    else if (f.kind === "url") out[f.key] = "/contact";
    else if (f.kind === "image") out[f.key] = { url: "https://cdn.example.com/a.jpg", key: null, alt: "" };
    else if (f.kind === "items") out[f.key] = Array.from({ length: Math.max(2, f.min) }, () => filled(f.fields));
    else if (f.kind === "records") out[f.key] = { kind: "property", ids: ["11111111-1111-4111-8111-111111111111"], labels: ["One"], layout: "card" };
  }
  return out;
}

function html(def: BlockDef, props: Props, locale: "en" | "ar"): string {
  const block = newBlock(def.type, props);
  return renderDesign({ ...emptyDesign(), blocks: [block] }, { ...ctx, locale }).html;
}

/** Each sizable field's own `_size`, set on one field at a time. */
function cases(def: BlockDef): { name: string; sized: Props }[] {
  const base = filled(def.fields);
  // The hero draws its second headline two ways, and a role stands alone only with no author.
  const out: { name: string; sized: Props }[] = [];
  for (const f of def.fields) {
    if (f.kind === "items") {
      for (const sub of f.fields) {
        if ((sub.kind !== "text" && sub.kind !== "textarea") || !sub.sizable) continue;
        const items = (base[f.key] as Props[]).map((item) => ({ ...item, [`${sub.key}_size`]: "l" }));
        out.push({ name: `${f.key}.${sub.key}`, sized: { ...base, [f.key]: items } });
      }
    } else if ((f.kind === "text" || f.kind === "textarea") && f.sizable) {
      out.push({ name: f.key, sized: { ...base, [`${f.key}_size`]: "l" } });
    }
  }
  return out;
}

describe("a text's own size", () => {
  const all = BLOCKS.flatMap((def) => cases(def).map((c) => ({ ...c, def, id: `${def.type}: ${c.name}` })));

  it("is offered on the text of every block that has any", () => {
    expect(all.length).toBeGreaterThan(40);
  });

  it.each(all)("$id is drawn larger, in both editions", ({ def, sized }) => {
    for (const locale of ["en", "ar"] as const) {
      expect(html(def, sized, locale)).not.toBe(html(def, filled(def.fields), locale));
    }
  });

  it("keeps small and large, and stores medium as nothing", () => {
    const stored = (size: string) =>
      normaliseDesign({ blocks: [{ id: "a", type: "quote", props: { quote: "q", quote_size: size } }] }).blocks[0]!.props.quote_size;
    expect(stored("s")).toBe("s");
    expect(stored("l")).toBe("l");
    expect(stored("m")).toBeUndefined();
    expect(stored("huge")).toBeUndefined();
  });
});
