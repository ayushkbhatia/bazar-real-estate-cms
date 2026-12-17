/**
 * The newsletter's block library: every kind of block an editor can add, its
 * fields and its defaults, and the ready-made presets the "Add block" panel
 * offers. Code, like the Page Builder's catalogue: a block is a template; what
 * fills it (words, images, colours) is the editor's, stored on the campaign.
 *
 * Adding a block: define it here, draw it in render.ts, and give it a preset
 * in presets.ts. `catalogue.test.ts` renders every preset in both languages.
 */

import type { BlockDef, FieldDef, ScalarFieldDef } from "./types";
import { BAZAR } from "./palette";
import { AMENITY_ICON_OPTIONS } from "./amenity-icons";

// ── Field helpers ────────────────────────────────────────────────

const text = (key: string, label: string, extra: Partial<Extract<ScalarFieldDef, { kind: "text" }>> = {}): ScalarFieldDef => ({
  kind: "text",
  key,
  label,
  ...extra,
});
const textarea = (key: string, label: string, help?: string): ScalarFieldDef => ({
  kind: "textarea",
  key,
  label,
  help: help ?? "**bold**, [link text](https://…) and line breaks work here.",
});
const url = (key: string, label: string): ScalarFieldDef => ({
  kind: "url",
  key,
  label,
  placeholder: "https://… or /page on the site",
  help: "A full address, a page on the site (/off-plan), mailto: or tel:.",
});
const color = (key: string, label: string, allowBlank = true): ScalarFieldDef => ({ kind: "color", key, label, allowBlank });
const image = (key: string, label: string, help?: string): ScalarFieldDef => ({ kind: "image", key, label, help });
const toggle = (key: string, label: string, help?: string): ScalarFieldDef => ({ kind: "toggle", key, label, help });
const select = (key: string, label: string, options: [string, string][]): ScalarFieldDef => ({
  kind: "select",
  key,
  label,
  options: options.map(([value, l]) => ({ value, label: l })),
});

const ALIGN = select("align", "Alignment", [
  ["start", "Start"],
  ["center", "Centre"],
  ["end", "End"],
]);
const PADDING = select("padding", "Space above and below", [
  ["none", "None"],
  ["s", "Small"],
  ["m", "Medium"],
  ["l", "Large"],
]);
const BACKGROUND = color("background", "Background", true);
/**
 * A second colour the background fades to, top to bottom. Blank is a flat
 * band. Chain blocks — this one A → B, the next B → C — for one band that
 * fades down a whole section (lib/newsletter/fill.ts).
 */
const BACKGROUND_TO = color("backgroundTo", "Fade to (at the bottom)", true);
const TEXT_COLOR = color("textColor", "Text colour", true);
const HEADING_SIZE = select("size", "Heading size", [
  ["s", "Small"],
  ["m", "Medium"],
  ["l", "Large"],
  ["xl", "Extra large"],
]);
const BUTTON: FieldDef[] = [
  text("buttonLabel", "Button label"),
  url("buttonUrl", "Button link"),
  color("buttonColor", "Button colour"),
  color("buttonTextColor", "Button text colour"),
  select("buttonStyle", "Button style", [
    ["solid", "Solid"],
    ["outline", "Outline"],
    ["link", "Text link"],
  ]),
];
/** Background, its fade, padding — the box every block sits in. */
const BOX: FieldDef[] = [BACKGROUND, BACKGROUND_TO, PADDING];

export const SOCIAL_NETWORKS = [
  ["instagram", "Instagram"],
  ["facebook", "Facebook"],
  ["x", "X (Twitter)"],
  ["linkedin", "LinkedIn"],
  ["youtube", "YouTube"],
  ["tiktok", "TikTok"],
  ["whatsapp", "WhatsApp"],
  ["website", "Website"],
  ["email", "Email"],
  ["phone", "Phone"],
] as const;

// ── The blocks ───────────────────────────────────────────────────

const DEFINITIONS: BlockDef[] = [
  {
    type: "hero",
    label: "Hero with background image",
    category: "Headers",
    description: "A full-width photograph with a logo, headline, line and button over it.",
    fields: [
      image("image", "Background image", "Wide and at least 1200px across. A colour fills in where an inbox won't show it."),
      color("overlayColor", "Overlay colour", false),
      { kind: "number", key: "overlayOpacity", label: "Overlay strength", min: 0, max: 90, step: 5, unit: "%" },
      select("logo", "Logo", [
        ["white", "Bazar logo in white"],
        ["brand", "Bazar logo in colour"],
        ["custom", "Another image"],
        ["none", "No logo"],
      ]),
      image("logoImage", "Logo image", "Used when the logo is “Another image”. PNG, twice its display width."),
      { kind: "number", key: "logoWidth", label: "Logo width", min: 60, max: 320, step: 10, unit: "px" },
      select("logoPosition", "Logo position", [
        ["top", "Top, above the headline"],
        ["bottom", "Bottom corner"],
        ["corners", "Top corner, a partner's logo in the other"],
      ]),
      image("partnerLogo", "Partner logo", "The developer's logo, in the top corner opposite Bazar's when the logo position is “Top corner”. A transparent PNG."),
      { kind: "number", key: "partnerLogoWidth", label: "Partner logo width", min: 40, max: 240, step: 10, unit: "px" },
      image("projectLogo", "Project logo", "The development's own logo, shown at the top. A transparent PNG reads best over the photo."),
      { kind: "number", key: "projectLogoWidth", label: "Project logo width", min: 80, max: 400, step: 10, unit: "px" },
      text("eyebrow", "Small line above"),
      text("heading", "Headline"),
      text("subheading", "Second headline"),
      select("subheadingStyle", "Second headline style", [
        ["serif", "Serif, like the headline"],
        ["caps", "Spaced capitals"],
      ]),
      text("tag", "Tag", { help: "A short line in an outlined pill under the headlines — “At Yas Point, Yas Island”." }),
      textarea("text", "Line under the headline"),
      ...BUTTON,
      text("note", "Small print at the bottom"),
      color("textColor", "Text colour", false),
      ALIGN,
      select("height", "Height", [
        ["s", "Short"],
        ["m", "Medium"],
        ["l", "Tall"],
      ]),
      select("shape", "Shape", [
        ["auto", "Fit the text"],
        ["wide", "Wide (2:1)"],
      ]),
      select("textPosition", "Headline position", [
        ["auto", "Automatic: bottom on a wide hero"],
        ["middle", "Middle"],
        ["bottom", "Bottom of the photo"],
      ]),
    ],
    defaults: {
      image: null,
      overlayColor: BAZAR.navy,
      overlayOpacity: 35,
      logo: "white",
      logoImage: null,
      logoWidth: 110,
      logoPosition: "top",
      partnerLogo: null,
      partnerLogoWidth: 90,
      projectLogo: null,
      projectLogoWidth: 220,
      shape: "auto",
      textPosition: "auto",
      eyebrow: "",
      heading: "New launch",
      subheading: "",
      subheadingStyle: "serif",
      tag: "",
      text: "",
      buttonLabel: "",
      buttonUrl: "",
      buttonColor: "",
      buttonTextColor: "",
      buttonStyle: "solid",
      note: "",
      textColor: "#FFFFFF",
      align: "center",
      height: "m",
    },
  },
  {
    type: "logo",
    label: "Logo bar",
    category: "Headers",
    description: "The logo (or wordmark) on a band of colour, with an optional link on the far side.",
    fields: [
      select("logo", "Logo", [
        ["brand", "Bazar logo in colour"],
        ["white", "Bazar logo in white"],
        ["custom", "Another image"],
      ]),
      image("logoImage", "Logo image"),
      { kind: "number", key: "logoWidth", label: "Logo width", min: 60, max: 320, step: 10, unit: "px" },
      text("linkLabel", "Link on the far side", { help: "“View in browser”, “bazarrealestate.ae”…" }),
      url("linkUrl", "Its link"),
      ALIGN,
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: { logo: "brand", logoImage: null, logoWidth: 110, linkLabel: "", linkUrl: "", align: "center", textColor: "", background: "", padding: "m" },
  },
  {
    type: "heading",
    label: "Heading",
    category: "Text",
    description: "A section heading, with a small line above it if you like.",
    fields: [
      text("eyebrow", "Small line above"),
      text("heading", "Heading"),
      HEADING_SIZE,
      select("font", "Typeface", [
        ["default", "As the page"],
        ["serif", "Serif"],
        ["sans", "Sans serif"],
      ]),
      ALIGN,
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: { eyebrow: "", heading: "A section heading", size: "l", font: "default", align: "center", textColor: "", background: "", padding: "s" },
  },
  {
    type: "text",
    label: "Paragraph",
    category: "Text",
    description: "Prose. Bold, links and line breaks.",
    fields: [
      textarea("text", "Text"),
      select("size", "Text size", [
        ["s", "Small"],
        ["m", "Normal"],
        ["l", "Large"],
      ]),
      ALIGN,
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: { text: "Write something here.", size: "m", align: "start", textColor: "", background: "", padding: "s" },
  },
  {
    type: "section",
    label: "Heading, text and button",
    category: "Text",
    description: "An introduction: heading, a paragraph and a call to action, centred on a band.",
    fields: [text("eyebrow", "Small line above"), text("heading", "Heading"), HEADING_SIZE, textarea("text", "Text"), ...BUTTON, ALIGN, TEXT_COLOR, ...BOX],
    defaults: {
      eyebrow: "",
      heading: "An address like no other",
      size: "l",
      text: "Introduce what this email is about in two or three sentences.",
      buttonLabel: "Register your interest",
      buttonUrl: "/contact",
      buttonColor: "",
      buttonTextColor: "",
      buttonStyle: "solid",
      align: "center",
      textColor: "",
      background: BAZAR.cream,
      padding: "l",
    },
  },
  {
    type: "quote",
    label: "Quote",
    category: "Text",
    description: "A pull quote or a client's words, with who said it.",
    fields: [
      textarea("quote", "Quote", "Without quotation marks — they're added."),
      text("author", "Who said it"),
      text("role", "Their title"),
      image("portrait", "Their photo", "Square; shown small and round."),
      ALIGN,
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: { quote: "The best advice we had all year.", author: "A Bazar client", role: "", portrait: null, align: "center", textColor: "", background: "", padding: "m" },
  },
  {
    type: "image",
    label: "Image",
    category: "Images",
    description: "A photograph, edge to edge or inset, with a link and a caption.",
    fields: [
      image("image", "Image"),
      text("alt", "Describe it (for screen readers and blocked images)"),
      url("link", "Link"),
      textarea("caption", "Caption"),
      toggle("fullBleed", "Edge to edge", "Off leaves a margin either side."),
      toggle("rounded", "Rounded corners"),
      select("shape", "Shape", [
        ["original", "As uploaded"],
        ["wide", "Wide (16:9)"],
        ["panorama", "Panorama (2:1)"],
        ["strip", "Strip (3:1)"],
      ]),
      ...BOX,
    ],
    defaults: { image: null, alt: "", link: "", caption: "", fullBleed: true, rounded: false, shape: "original", background: "", padding: "none" },
  },
  {
    type: "image_text",
    label: "Image beside text",
    category: "Images",
    description: "A photograph on one side, a heading, text and button on the other.",
    fields: [
      image("image", "Image"),
      text("alt", "Describe the image"),
      select("side", "Image side", [
        ["start", "Start"],
        ["end", "End"],
      ]),
      text("eyebrow", "Small line above"),
      text("heading", "Heading"),
      textarea("text", "Text"),
      ...BUTTON,
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      image: null,
      alt: "",
      side: "start",
      eyebrow: "",
      heading: "Living, considered",
      text: "A few lines about this.",
      buttonLabel: "Discover more",
      buttonUrl: "",
      buttonColor: "",
      buttonTextColor: "",
      buttonStyle: "link",
      textColor: "",
      background: "",
      padding: "m",
    },
  },
  {
    type: "gallery",
    label: "Image row",
    category: "Images",
    description: "Two to four photographs side by side — inset with gaps, or edge to edge as one strip.",
    fields: [
      {
        kind: "items",
        key: "items",
        label: "Images",
        itemLabel: "Image",
        min: 2,
        max: 4,
        fields: [image("image", "Image"), text("alt", "Describe it"), url("link", "Link"), text("caption", "Caption")],
      },
      toggle("fullBleed", "Edge to edge", "No margin and no gaps: the photos meet in one strip across the email."),
      select("shape", "Shape", [
        ["original", "As uploaded"],
        ["landscape", "Landscape (4:3)"],
        ["square", "Square"],
        ["portrait", "Portrait (3:4)"],
      ]),
      toggle("rounded", "Rounded corners"),
      ...BOX,
    ],
    defaults: {
      items: [{ image: null, alt: "", link: "", caption: "" }, { image: null, alt: "", link: "", caption: "" }],
      fullBleed: false,
      shape: "original",
      rounded: false,
      background: "",
      padding: "s",
    },
  },
  {
    type: "features",
    label: "Feature columns",
    category: "Columns",
    description: "Two or three short points side by side — “Private beach · Five-star living · Golf views”.",
    fields: [
      text("heading", "Heading"),
      HEADING_SIZE,
      {
        kind: "items",
        key: "items",
        label: "Columns",
        itemLabel: "Column",
        min: 2,
        max: 4,
        fields: [image("icon", "Icon or photo", "Optional. Small PNG for an icon; a photo fills the column."), text("title", "Title"), textarea("text", "Text")],
      },
      toggle("dividers", "Lines between columns"),
      ALIGN,
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      heading: "",
      size: "m",
      items: [
        { icon: null, title: "First point", text: "A line about it" },
        { icon: null, title: "Second point", text: "A line about it" },
        { icon: null, title: "Third point", text: "A line about it" },
      ],
      dividers: true,
      align: "center",
      textColor: "",
      background: "",
      padding: "m",
    },
  },
  {
    type: "cards",
    label: "Cards",
    category: "Columns",
    description: "Two or three cards, each a photo, title, line and link — offers, events, services.",
    fields: [
      text("heading", "Heading"),
      {
        kind: "items",
        key: "items",
        label: "Cards",
        itemLabel: "Card",
        min: 1,
        max: 3,
        fields: [image("image", "Photo"), text("title", "Title"), textarea("text", "Text"), text("linkLabel", "Link label"), url("url", "Link")],
      },
      color("cardBackground", "Card background"),
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      heading: "",
      items: [
        { image: null, title: "Card title", text: "A line about it.", linkLabel: "Find out more", url: "" },
        { image: null, title: "Card title", text: "A line about it.", linkLabel: "Find out more", url: "" },
      ],
      cardBackground: "#FFFFFF",
      textColor: "",
      background: BAZAR.cream,
      padding: "m",
    },
  },
  {
    type: "stats",
    label: "Numbers",
    category: "Columns",
    description: "Two to four big figures with a label under each — yields, prices, handover year.",
    fields: [
      text("heading", "Heading"),
      {
        kind: "items",
        key: "items",
        label: "Figures",
        itemLabel: "Figure",
        min: 2,
        max: 4,
        fields: [text("value", "Figure", { help: "“7.2%”, “AED 1.9M”, “Q4 2028”." }), text("label", "Label")],
      },
      select("size", "Figure size", [
        ["m", "Medium"],
        ["l", "Large"],
      ]),
      toggle("dividers", "Lines between figures"),
      color("valueColor", "Figure colour"),
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      heading: "",
      items: [
        { value: "7.2%", label: "Expected rental yield" },
        { value: "Q4 2028", label: "Handover" },
        { value: "60/40", label: "Payment plan" },
      ],
      size: "m",
      dividers: false,
      valueColor: "",
      textColor: "",
      background: "",
      padding: "m",
    },
  },
  {
    type: "tiles",
    label: "Unit tiles",
    category: "Columns",
    description: "Boxed tiles, a figure over a word — “1 Bedroom · 2 Bedroom · Studio”. Rows of two to four, the last one centred.",
    fields: [
      text("heading", "Heading"),
      HEADING_SIZE,
      {
        kind: "items",
        key: "items",
        label: "Tiles",
        itemLabel: "Tile",
        min: 1,
        max: 12,
        fields: [
          text("value", "Figure", { help: "“1”, “2”, “3” — or blank for a word alone, like Studio." }),
          text("label", "Word", { help: "“Bedroom”, “Bedroom + maid”, “Studio”." }),
        ],
      },
      select("columns", "Tiles in a row", [
        ["2", "Two"],
        ["3", "Three"],
        ["4", "Four"],
      ]),
      select("shape", "Corners", [
        ["square", "Square"],
        ["rounded", "Rounded"],
      ]),
      color("tileColor", "Tile outline and text"),
      color("tileFill", "Tile fill"),
      { kind: "number", key: "tileOpacity", label: "Fill strength", min: 0, max: 100, step: 5, unit: "%" },
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      heading: "Residences",
      size: "l",
      items: [
        { value: "", label: "Studio" },
        { value: "1", label: "Bedroom" },
        { value: "2", label: "Bedroom" },
        { value: "3", label: "Bedroom" },
      ],
      columns: "3",
      shape: "rounded",
      tileColor: "",
      tileFill: "#FFFFFF",
      tileOpacity: 14,
      textColor: "",
      background: "",
      padding: "m",
    },
  },
  {
    type: "price",
    label: "Price",
    category: "Columns",
    description: "A price set large, with a line above it — “Starting price · AED 1.66 Million”.",
    fields: [
      text("label", "Line above", { help: "“Starting price”, “Prices from”." }),
      text("currency", "Currency", { help: "“AED” — in Arabic “درهم”. English writes it before the figure, Arabic after." }),
      text("value", "Figure", { help: "“1.66”, “950,000”." }),
      text("unit", "Word after the figure", { help: "“Million” — in Arabic “مليون”. Blank for a full figure." }),
      text("note", "Small line under it"),
      select("size", "Figure size", [
        ["m", "Medium"],
        ["l", "Large"],
        ["xl", "Extra large"],
      ]),
      color("valueColor", "Figure colour"),
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      label: "Starting price",
      currency: "AED",
      value: "1.66",
      unit: "Million",
      note: "",
      size: "l",
      valueColor: "",
      textColor: "",
      background: "",
      padding: "m",
    },
  },
  {
    type: "amenities",
    label: "Amenity icons",
    category: "Lists & details",
    description: "A grid of line icons, each over an amenity's name — a pool, a gym, a cabana — under a group title.",
    fields: [
      text("heading", "Heading"),
      HEADING_SIZE,
      textarea("intro", "Line under the heading"),
      text("group", "Group title", { help: "Small capitals over the icons — “Outdoor leisure & recreation”." }),
      {
        kind: "items",
        key: "items",
        label: "Amenities",
        itemLabel: "Amenity",
        min: 1,
        max: 18,
        fields: [
          select("icon", "Icon", AMENITY_ICON_OPTIONS),
          image("image", "Your own icon", "Optional: a square PNG that replaces the drawing."),
          text("label", "Name"),
        ],
      },
      select("columns", "Icons in a row", [
        ["3", "Three"],
        ["4", "Four"],
        ["5", "Five"],
        ["6", "Six"],
      ]),
      { kind: "number", key: "iconSize", label: "Icon size", min: 24, max: 64, step: 2, unit: "px" },
      color("iconColor", "Icon colour"),
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      heading: "",
      size: "m",
      intro: "",
      group: "Outdoor leisure & recreation",
      items: [
        { icon: "garden", image: null, label: "Landscaped gardens" },
        { icon: "pool", image: null, label: "Swimming pools" },
        { icon: "cabana", image: null, label: "Pool cabanas" },
        { icon: "lounge", image: null, label: "Residents' lounge" },
        { icon: "bbq", image: null, label: "BBQ & outdoor dining" },
        { icon: "active", image: null, label: "Active spaces" },
      ],
      columns: "6",
      iconSize: 34,
      iconColor: "",
      textColor: "",
      background: "",
      padding: "m",
    },
  },
  {
    type: "chips",
    label: "Tags",
    category: "Lists & details",
    description: "A row of outlined tags — unit types, areas, amenities.",
    fields: [
      text("heading", "Heading"),
      HEADING_SIZE,
      textarea("intro", "Line under the heading"),
      { kind: "items", key: "items", label: "Tags", itemLabel: "Tag", min: 1, max: 10, fields: [text("label", "Tag")] },
      select("shape", "Shape", [
        ["square", "Square"],
        ["rounded", "Rounded"],
        ["pill", "Pill"],
      ]),
      color("chipColor", "Tag colour"),
      color("chipFill", "Tag fill"),
      ALIGN,
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      heading: "A home for every way of living",
      size: "m",
      intro: "",
      items: [{ label: "1–4 bedroom apartments" }, { label: "Duplexes" }, { label: "Penthouses" }],
      shape: "square",
      chipColor: "",
      chipFill: "",
      align: "center",
      textColor: "",
      background: BAZAR.cream,
      padding: "m",
    },
  },
  {
    type: "list",
    label: "List",
    category: "Lists & details",
    description: "A list in one or two columns — amenities, highlights, what's included.",
    fields: [
      text("heading", "Heading"),
      HEADING_SIZE,
      textarea("intro", "Line under the heading"),
      { kind: "items", key: "items", label: "Items", itemLabel: "Item", min: 1, max: 24, fields: [text("text", "Item")] },
      select("columns", "Columns", [
        ["1", "One"],
        ["2", "Two"],
      ]),
      select("marker", "Marker", [
        ["rule", "Line under each"],
        ["dot", "Dot"],
        ["check", "Tick"],
        ["dash", "Dash"],
      ]),
      ALIGN,
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      heading: "A lifestyle designed around you",
      size: "m",
      intro: "",
      items: [{ text: "Fitness centre" }, { text: "Children's play areas" }, { text: "Steam and sauna" }, { text: "Residents' lounge" }],
      columns: "2",
      marker: "rule",
      align: "center",
      textColor: "",
      background: BAZAR.cream,
      padding: "m",
    },
  },
  {
    type: "key_values",
    label: "At a glance",
    category: "Lists & details",
    description: "Label and value on each line — developer, location, unit types, handover.",
    fields: [
      text("heading", "Heading"),
      HEADING_SIZE,
      {
        kind: "items",
        key: "items",
        label: "Lines",
        itemLabel: "Line",
        min: 1,
        max: 16,
        fields: [text("label", "Label"), text("value", "Value")],
      },
      toggle("rules", "Lines between rows"),
      toggle("boldValues", "Values in bold"),
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      heading: "At a glance",
      size: "m",
      items: [
        { label: "Developer", value: "" },
        { label: "Location", value: "" },
        { label: "Unit types", value: "" },
        { label: "Handover", value: "" },
      ],
      rules: true,
      boldValues: true,
      textColor: "",
      background: BAZAR.cream,
      padding: "m",
    },
  },
  {
    type: "person",
    label: "Advisor card",
    category: "Lists & details",
    description: "A person to talk to: photo, name, title, and how to reach them.",
    fields: [
      image("photo", "Photo", "Square; shown round."),
      text("name", "Name"),
      text("role", "Title"),
      textarea("text", "A line from them"),
      text("phone", "Phone", { translatable: false, help: "+971 …" }),
      text("whatsapp", "WhatsApp", { translatable: false, help: "+971 …" }),
      text("email", "Email", { translatable: false }),
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: { photo: null, name: "Your advisor", role: "Senior property advisor", text: "", phone: "", whatsapp: "", email: "", textColor: "", background: "", padding: "m" },
  },
  {
    type: "button",
    label: "Button",
    category: "Calls to action",
    description: "One button on its own.",
    fields: [
      text("label", "Label"),
      url("url", "Link"),
      color("buttonColor", "Colour"),
      color("buttonTextColor", "Text colour"),
      select("buttonStyle", "Style", [
        ["solid", "Solid"],
        ["outline", "Outline"],
        ["link", "Text link"],
      ]),
      select("shape", "Corners", [
        ["square", "Square"],
        ["rounded", "Rounded"],
        ["pill", "Pill"],
      ]),
      toggle("fullWidth", "Full width"),
      ALIGN,
      ...BOX,
    ],
    defaults: { label: "Book a private consultation", url: "/contact", buttonColor: "", buttonTextColor: "", buttonStyle: "solid", shape: "square", fullWidth: false, align: "center", background: "", padding: "s" },
  },
  {
    type: "cta_band",
    label: "Call-to-action band",
    category: "Calls to action",
    description: "A coloured band with a heading, a line and one or two buttons — the closing ask.",
    fields: [
      text("eyebrow", "Small line above"),
      text("heading", "Heading"),
      HEADING_SIZE,
      textarea("text", "Text"),
      text("primaryLabel", "First button"),
      url("primaryUrl", "First button link"),
      color("primaryColor", "First button colour"),
      color("primaryTextColor", "First button text"),
      text("secondaryLabel", "Second button"),
      url("secondaryUrl", "Second button link"),
      color("secondaryColor", "Second button colour"),
      color("secondaryTextColor", "Second button text"),
      ALIGN,
      color("textColor", "Text colour", false),
      color("background", "Background", false),
      BACKGROUND_TO,
      PADDING,
    ],
    defaults: {
      eyebrow: "",
      heading: "Availability is limited",
      size: "m",
      text: "Be among the first to receive floor plans, prices and launch availability.",
      primaryLabel: "Register for priority access",
      primaryUrl: "/contact",
      primaryColor: BAZAR.cream,
      primaryTextColor: BAZAR.navy,
      secondaryLabel: "Book a private consultation",
      secondaryUrl: "/contact",
      secondaryColor: BAZAR.ink,
      secondaryTextColor: "#FFFFFF",
      align: "center",
      textColor: "#FFFFFF",
      background: BAZAR.navy,
      padding: "l",
    },
  },
  {
    type: "records",
    label: "Listings, projects or articles",
    category: "From the site",
    description: "Live cards for the site's own listings, projects, articles or area guides — drawn in each reader's language, at today's prices.",
    fields: [text("heading", "Heading"), HEADING_SIZE, textarea("intro", "Line under the heading"), { kind: "records", key: "records", label: "What to feature" }, ...BOX],
    defaults: { heading: "", size: "m", intro: "", records: null, background: "", padding: "m" },
  },
  {
    type: "social",
    label: "Social links",
    category: "Footer",
    description: "A row of icons linking to Bazar's profiles.",
    fields: [
      {
        kind: "items",
        key: "items",
        label: "Profiles",
        itemLabel: "Profile",
        min: 1,
        max: 10,
        fields: [select("network", "Network", SOCIAL_NETWORKS.map(([v, l]) => [v, l])), url("url", "Link")],
      },
      select("tone", "Icons", [
        ["dark", "Dark"],
        ["light", "Light (for dark backgrounds)"],
      ]),
      ALIGN,
      ...BOX,
    ],
    defaults: {
      items: [
        { network: "instagram", url: "https://www.instagram.com/" },
        { network: "linkedin", url: "https://www.linkedin.com/" },
        { network: "website", url: "/" },
      ],
      tone: "dark",
      align: "center",
      background: "",
      padding: "s",
    },
  },
  {
    type: "contact",
    label: "Contact and footer",
    category: "Footer",
    description: "Company name, address, phone, WhatsApp, email and a row of links.",
    fields: [
      text("company", "Company"),
      textarea("address", "Address"),
      text("phone", "Phone", { translatable: false }),
      text("whatsapp", "WhatsApp", { translatable: false }),
      text("email", "Email", { translatable: false }),
      text("legal", "Licence line", { help: "ORN, RERA or licence number." }),
      {
        kind: "items",
        key: "links",
        label: "Links",
        itemLabel: "Link",
        min: 0,
        max: 6,
        fields: [text("label", "Label"), url("url", "Link")],
      },
      ALIGN,
      TEXT_COLOR,
      ...BOX,
    ],
    defaults: {
      company: "Bazar Real Estate",
      address: "Abu Dhabi, United Arab Emirates",
      phone: "",
      whatsapp: "",
      email: "",
      legal: "Bazar Real Estate Brokerage LLC · ORN 28041",
      links: [
        { label: "About us", url: "/about" },
        { label: "Our advisors", url: "/agents" },
        { label: "bazarrealestate.ae", url: "/" },
      ],
      align: "center",
      textColor: "",
      background: "",
      padding: "m",
    },
  },
  {
    type: "divider",
    label: "Divider",
    category: "Spacing",
    description: "A thin line across the column.",
    fields: [color("color", "Line colour"), { kind: "number", key: "width", label: "Width", min: 10, max: 100, step: 5, unit: "%" }, ...BOX],
    defaults: { color: "", width: 100, background: "", padding: "s" },
  },
  {
    type: "spacer",
    label: "Space",
    category: "Spacing",
    description: "Empty space, in a colour if you like.",
    fields: [{ kind: "number", key: "height", label: "Height", min: 8, max: 120, step: 4, unit: "px" }, BACKGROUND, BACKGROUND_TO],
    defaults: { height: 32, background: "" },
  },
];

/**
 * Which texts another control already sizes: the block's "Heading size", a
 * paragraph's "Text size", a price's or the numbers' "Figure size". An image
 * description is never seen. Every other text carries its own size.
 */
function unsized(type: string, hasSize: boolean, key: string, inItem: boolean): boolean {
  if (key === "alt") return true;
  if (!hasSize) return false;
  if (inItem) return type === "stats" && key === "value";
  if (type === "text") return key === "text";
  if (type === "price") return key === "value";
  return type !== "stats" && key === "heading";
}

function markSizable<F extends FieldDef>(f: F, type: string, hasSize: boolean, inItem = false): F {
  if (f.kind === "items") return { ...f, fields: f.fields.map((sub) => markSizable(sub, type, hasSize, true)) };
  if (f.kind !== "text" && f.kind !== "textarea") return f;
  return { ...f, sizable: !unsized(type, hasSize, f.key, inItem) };
}

export const BLOCKS: BlockDef[] = DEFINITIONS.map((def) => {
  const hasSize = def.fields.some((f) => f.key === "size");
  return { ...def, fields: def.fields.map((f) => markSizable(f, def.type, hasSize)) };
});

const BY_TYPE = new Map(BLOCKS.map((b) => [b.type, b]));

export function blockDef(type: string): BlockDef | undefined {
  return BY_TYPE.get(type);
}

/** Every field a translatable text lives in, item fields included: what the Arabic edition must fill. */
export function isTranslatable(f: FieldDef): boolean {
  return (f.kind === "text" || f.kind === "textarea") && f.translatable !== false;
}
