/**
 * Document-level CSS: design tokens and a minimal reset.
 *
 * Everything else is a `css({})` mixin next to the component that uses it.
 * This file exists for the three things a mixin cannot express:
 *
 *   1. custom properties on `:root`,
 *   2. bare element selectors (`body`, `*`),
 *   3. at-rules that apply to the document rather than a class (`@page`).
 *
 * ## Where the values come from
 *
 * One address per value, on the design canvas: `01 Primitiva a sémantika.dc.html` carries the palette and
 * `02 Zkouška tvar a doklad.dc.html` in `04` and `02 Zkouška tvar a doklad - doklad.dc.html` in `05`
 * the two type scales, with why
 * the app scale has two ratios under `04`'s *Dva poměry, dva zlomy*. The two are
 * halves of one token document and no value stands in both, which is what keeps
 * the rule `07` states in so many words: *„V tokens.ts patří jedna adresa, ne
 * dvě."* One address is the point: a value carried by two documents is a value
 * nobody can verify, because nothing says which of them is wrong. The component
 * library — `03 Základ a vstupy`, `04 Navigace a hlášky`, `06 Tvar dokladu`,
 * `05 Řádek tabulky` and `07 Vystavení a historie` — decides component states and
 * shape, and is not where a value is checked.
 *
 * The port from `04` is deliberately short of two tokens the design's `:root`
 * carries, and `04`'s *Rodiny* table says so: `--font-heading` *„Aplikace token
 * nečte"*, `--font-heading-weight` *„v kódu se zavede, až se rozejde s 600"*.
 * `--font-heading` is `--font-body` value for value and `--font-heading-weight`
 * is `--font-weight-semibold` under a second name, so both would arrive as
 * aliases with no reader. A heading here is a weight and a tracking, not a
 * family; the token is introduced the day it means a change rather than a second
 * address for the same one. The pair stays in the design's `:root` because a
 * drawing states an intent, and `04` records that the app does not read it.
 *
 * The same table settles what decides between `--font-body` and `--font-mono`;
 * that rule is written out at the family itself, below.
 *
 * Three things the CSS below cannot say for itself:
 *
 * **The dark value is copied, not derived.** The design writes both values out
 * for all 45 semantic tokens, so nothing here is computed from its light twin.
 * Where light steps down a ramp (600 → 700 → 800) dark steps up (400 → 300 →
 * 200) and tinted fills fall from 100 to 950, but that is the rule the design
 * followed — not one this file applies.
 *
 * **The design page writes two maps; this file writes one.** There the semantics
 * appear twice, under `:root, [data-theme="light"]` and `[data-theme="dark"]` —
 * a document has to render both to show them side by side. `light-dark()` says
 * the same thing once per token, which is the point: two maps are two places a
 * token can be edited, and the second one is the one that gets forgotten.
 * `data-theme` is then only ever a `color-scheme`, never a second palette.
 *
 * **Only the semantic layer carries the `--color-` prefix.** The design page
 * prefixes the primitive ramps too (`--color-charcoal-800`); the app keeps them
 * bare. Components are being moved off the ramps entirely, so prefixing names
 * that are on their way out would churn 154 references to no end.
 *
 * Status colours carry meaning and the design fixes it: green done, amber
 * waiting on you, red gone wrong, blue in flight, grey out of play.
 */

/**
 * The printed document's own values — eleven colours and a type scale of its
 * own — single-valued and outside both theme maps. A rule saying "the document
 * ignores the theme" can be broken by writing `--color-bg` into it by accident;
 * a separate set cannot, because the token that would lead back into the theme
 * is not there.
 *
 * Exported on its own because the invoice preview renders its own `<html>` and
 * never receives `APP_TOKENS_CSS` — it gets this and nothing else, so the
 * guarantee is structural rather than a convention someone has to remember.
 *
 * Growth rule, from the design: name what the paper draws and cannot be checked
 * anywhere else; fold what differs from its nearest token by a few units. If a
 * rule on paper needs more weight, that is thickness or spacing, not a fourth
 * shade of grey.
 *
 * The type scale is the same rule applied to sizes, and it is what makes the
 * list nine long rather than twelve: 9.75pt folded into 10, and 9pt and 8pt into
 * 8.5. The largest merge is half a point — 0.18 mm on paper, which nobody finds
 * with a loupe — and in exchange three sizes stop being three decisions nothing
 * could check. A tenth size has to earn the same test: something the paper draws
 * that no existing token is within half a point of.
 */
const DOC_TOKENS = `
  --doc-bg: #ffffff;
  --doc-ink: #1a1d24;
  /* Body text — addresses, IČO/DIČ, the note, the VAT sentence. A step between
     --doc-ink and --doc-ink-soft, and the most-read text on the sheet. */
  --doc-ink-body: #4b5563;
  --doc-ink-soft: #6b7280;
  --doc-line: #e2ebf3;
  --doc-line-soft: #f0f4f8;
  /* Fills on paper are one role, and the payment band is the only thing that takes it:
     the square promising a QR code is an outline, because a filled block there would cut
     the stroke of the mark running under the column. */
  --doc-panel: #f8fafb;
  /* The squares behind a transparent signature. It lives here rather than in
     the theme because the signature is an artefact that gets printed on paper —
     showing it on paper is truer than repainting it, and a dark chequer would
     hide the dark ink it exists to reveal. */
  --doc-check: #eef0f3;
  /* What marks a sheet as not an ordinary document: the word across the page —
     KONCEPT or STORNO — and the overdue sentence. Named for the role and not for
     danger on purpose — \`--color-danger-*\` inverts in dark, so a pair that read as
     danger would invite someone to repoint it, and the invoice would print black.
     The fill has no reader on the sheet yet: it belongs to the overdue sentence
     (\`27 Doklad\` 9), which the document does not draw. */
  --doc-mark: #9f1239;
  --doc-mark-fill: #ffe4e6;

  /* One family, and the name says so: the app has three and the paper has one,
     because on a document the hierarchy is size and weight rather than a second
     typeface. Named \`--doc-font-family\` rather than \`--doc-font-body\` so that
     nothing invites a heading face to fill a slot that was left open for it —
     not even the NÁHLED marker on the draft band, which is set in this one.

     \`02 Zkouška tvar a doklad - doklad\` 05: *"v sadě dokumentu stojí právě jedna rodina"*. A request for
     a second carries the proof that the difference it would draw is beyond
     position, alignment, capitals, tracking, size and weight — and that it is
     about a document rather than about a draft of one.

     Nothing here may need downloading. Inter is a web font and the converter
     fetches nothing, so a face named here that had to arrive over the network
     would be silently swapped for whatever the renderer had — the same invoice,
     a different document. */
  --doc-font-family: Arial, Helvetica, sans-serif;

  /* Type, in points, and that unit is the whole boundary. The app's ladder is
     \`rem\` and may move with the browser and the device; this is an impression
     on A4 and must not move at all. A flat list with no ratio, because there
     never was one — 9.75pt was not a power of anything, it was what fitted on
     the line, and a ratio nobody may change is decoration rather than a scale.
     Names are therefore roles on paper: a size name would promise a step to the
     next one, and between two of these there is none.

     No \`rem\`, no \`pow()\`, no \`calc()\` anywhere below. The sheet is POSTed to
     Apps Script to be turned into a PDF, and the converter is asked for nothing
     it might not have. */
  --doc-font-size-title: 21pt;
  --doc-font-size-amount: 19.5pt;
  --doc-font-size-number: 16.5pt;
  --doc-font-size-total: 13pt;
  --doc-font-size-party: 12pt;
  --doc-font-size-body: 11pt;
  --doc-font-size-meta: 10pt;
  --doc-font-size-label: 8.5pt;
  --doc-font-size-fine: 7pt;

  --doc-line-height-title: 1.1;
  --doc-line-height-amount: 1.1;
  --doc-line-height-number: 1.15;
  --doc-line-height-total: 1.2;
  --doc-line-height-party: 1.3;
  --doc-line-height-body: 1.55;
  --doc-line-height-meta: 1.55;
  --doc-line-height-label: 1.3;
  --doc-line-height-fine: 1.6;

  /* In points, like the sizes they go with, and deliberately not converted to
     \`em\`: the sheet is measured in one system and reads in one. \`tight\` carries
     the title, the document number and the total — both halves of the header set
     alike — and \`normal\` the column they sit in, so a block that names no tracking
     inherits a step rather than a default. There is no third: the KONCEPT and STORNO
     mark's 4pt is that one shape's own measurement at 76pt, not a rung. */
  --doc-tracking-tight: -0.4pt;
  --doc-tracking-normal: 0;

  /* The one corner the paper rounds, in the paper's own unit — 6 pt is 8 px exactly, so
     nothing on screen moved when it stopped coming from the app's \`--radius-md\`. A fill and
     its corner describe the same surface, and the fill has been named here since 10 Aug;
     leaving the corner on the app's ladder was an oversight, not a decision.

     **No suffix, because there is no ladder.** A second step arrives when the paper grows a
     surface whose corner claims something different — not because a drawing reached for the
     app's \`sm\` one day and its \`md\` the next. That is how a scale appears by accident, and
     the two surfaces this serves — the payment band and the overdue sentence — read as one
     kind of thing: tinted wrappers around content meant to be read as a block. \`02 Zkouška tvar a doklad - doklad\` 05. */
  --doc-radius: 6pt;
`

/** The document set alone, for a document that carries no other stylesheet. */
export const DOC_TOKENS_CSS = `:root {${DOC_TOKENS}}
`

export const APP_TOKENS_CSS = `
:root {
  /* Primitives — Tailwind steps, copied value for value. Every ramp is written
     out whole, including the steps only dark reaches, so a shade is never
     invented at the point it is first needed. */
  --charcoal-50: #f8fafb;
  --charcoal-100: #f0f4f8;
  /* The light end is the family's own, not Tailwind's: 200, 250 and 300 are measured
     on charcoal's hue of 258° with chroma rising step by step towards the 600 the
     ramp peaks at. Lightness is untouched, so no line drawn in them got stronger or
     weaker — they stopped being a different colour from the ramp, nothing else.
     \`Primitiva a sémantika\` 01. */
  --charcoal-200: #e4eaf4;
  --charcoal-250: #d8dfea;
  --charcoal-300: #ccd5e1;
  --charcoal-400: #9ca3af;
  --charcoal-500: #6b7280;
  --charcoal-600: #4b5563;
  /* The 600 → 700 jump was always too wide for a divider. On a dark surface it
     shows: 700 disappears into the page and 600 draws a rule across it. */
  --charcoal-650: #333a44;
  --charcoal-700: #1e2229;
  --charcoal-800: #1a1d24;
  --charcoal-900: #14171c;

  --violet-100: #ede9fe;
  --violet-200: #ddd6fe;
  --violet-300: #c4b5fd;
  --violet-400: #a78bfa;
  --violet-500: #8b5cf6;
  --violet-600: #7c3aed;
  --violet-700: #6d28d9;
  --violet-800: #5b21b6;
  --violet-950: #2e1065;

  --emerald-100: #d1fae5;
  --emerald-300: #6ee7b7;
  --emerald-600: #059669;
  --emerald-800: #065f46;
  --emerald-950: #022c22;

  --amber-100: #fef3c7;
  --amber-300: #fcd34d;
  --amber-600: #d97706;
  --amber-800: #92400e;
  --amber-950: #451a03;

  --rose-100: #ffe4e6;
  --rose-300: #fda4af;
  --rose-400: #fb7185;
  --rose-600: #e11d48;
  --rose-800: #9f1239;
  --rose-950: #4c0519;

  --azure-100: #dbeafe;
  --azure-300: #93c5fd;
  --azure-600: #2563eb;
  --azure-800: #1e40af;
  --azure-950: #172554;

  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --radius-pill: 999px;

  --font-body: "Inter", system-ui, sans-serif;
  /* The line between the two families is *a sentence against a transcript*, not
     text against numbers — design's wording, and the test it gives is: does the
     reader say this out loud, or copy it character by character?

     Read aloud, so \`--font-body\`: an invoice number, an IČO, an amount, a date.
     Those are sentences about money and a person dictates them down a phone or
     types them into a bank; columns line up under \`.num\` below, which is figures
     in this same face, not a second family.

     Copied character by character, so \`--font-mono\`: structured input the user
     writes a line at a time, where the line is the unit of data (the code lists'
     textarea), and a literal to be inserted exactly as written (the \`{mesic}\`
     marks). Those two are the whole of it today, and they are what the rule
     picks rather than what it was drawn around.

     It is emphatically *not* for invoice numbers. \`04\` puts them under
     \`--font-body\` by name — *„všechna čísla, která se čtou — číslo dokladu, IČO,
     částka, datum"* — and every screen document sets the number in Inter with
     tabular figures. A token name set in monospace in the design's own tables is
     how the documentation writes a name, not a use in the app. */
  --font-mono: ui-monospace, Menlo, Consolas, monospace;

  /* These three and no fourth: \`document.tsx\` asks Google Fonts for
     \`wght@400;500;600\` and gets exactly those cuts. A weight token without a cut
     behind it is synthesised by the browser, which looks like a broken font
     rather than a missing request. */
  --font-weight-regular: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;

  /* The app's ladder, in \`rem\` — the half of the type system that is allowed to
     move. \`1rem\` stays whatever the reader set in their browser, so enlarging
     text enlarges the app down to the table headings.

     \`--font-size\` is the anchor written down, not a declaration anybody reads:
     the steps say \`1rem\` literally and nothing points at this token. It must
     never reach \`html { font-size }\` either — that would pin the ladder to 16px
     and take the reader's setting away, which is the one thing this port can get
     wrong.

     Steps are live rather than precomputed so that changing a ratio recomputes
     the row instead of turning thirty written values into thirty lies.

     Two ratios, and they read as a duplicate at rest — resist folding them. The
     frozen one carries \`sm\`, which is the table row: exponents count from the
     anchor, so one shared ratio getting smaller on a phone would make everything
     below \`md\` *larger*, and the list would re-break rather than re-flow. The
     dense end is already at the floor of legibility and a smaller screen must not
     make it worse. Only the display end breathes. */
  --font-size: 16px;
  --type-scale-ratio: 1.125;
  --type-scale-ratio-lg: 1.125;

  --font-size-3xs: calc(1rem * pow(var(--type-scale-ratio), -4));
  --font-size-2xs: calc(1rem * pow(var(--type-scale-ratio), -3));
  --font-size-xs: calc(1rem * pow(var(--type-scale-ratio), -2));
  --font-size-sm: calc(1rem * pow(var(--type-scale-ratio), -1));
  --font-size-md: 1rem;
  --font-size-lg: calc(1rem * pow(var(--type-scale-ratio-lg), 1));
  --font-size-xl: calc(1rem * pow(var(--type-scale-ratio-lg), 2));
  --font-size-2xl: calc(1rem * pow(var(--type-scale-ratio-lg), 3));
  /* Not \`3xl\`…\`6xl\`. Once a step is written as \`pow(ratio, n)\` its name promises
     an exponent, and the old \`5xl\` was the sixth power — a lie in a token. These
     two are not the ladder continued: they are the empty-state figure and the
     document title, the only two sizes the app has above a screen heading. */
  --font-size-display-sm: calc(1rem * pow(var(--type-scale-ratio-lg), 6));
  --font-size-display-lg: calc(1rem * pow(var(--type-scale-ratio-lg), 7));

  --line-height-3xs: 1.45;
  --line-height-2xs: 1.5;
  --line-height-xs: 1.6;
  --line-height-sm: 1.55;
  --line-height-md: 1.55;
  --line-height-lg: 1.45;
  --line-height-xl: 1.4;
  --line-height-2xl: 1.35;
  --line-height-display-sm: 1.2;
  --line-height-display-lg: 1.15;

  /* Two steps of the ladder itself, and still no "wide" one: the mono literals an app
     screen sets — the \`{mesic}\` marks — are copied character by character, which tracking
     does not help, and 0.04em was a step nothing had measured. \`Zkouška tvar a doklad\` 04. */
  --tracking-tight: -0.02em;
  --tracking-normal: 0;
  /* The third step the note above refused, and on the terms it set: a measured value for a
     case that exists. 13 Aug 2026 gave the doklad's *read* item tables a small-caps header —
     the app's only small caps — and 0.08em is the value five drawings set it at, on the 2xs
     micro-label it was measured on in the first place. Named for the role rather than "wide",
     because that is the only thing it may ever be used for: a header over columns of figures
     that is not meant to be read as text. A form's field labels are ordinary text and keep
     --tracking-normal. */
  --tracking-caps: 0.08em;

  /* The printed document, declared once above and interpolated here so the app
     and the document read the same source rather than two copies of it. */
${DOC_TOKENS}}

/* The only thing that changes with the viewport, and it changes one token. Here
   rather than at the foot of the file — source order settles the cascade either
   way, so the tie goes to sitting under the declaration being rewritten.

   The breakpoints are the two the app already has: 1000 reshuffles the forms,
   640 already shrinks the wordmark on the sign-in page. 720 stays layout-only —
   the panel stacking there moves text without changing how much of it fits, and
   three typographic breakpoints would be one more than the app has states.

   Written flat rather than nested inside \`:root\`. CSS Nesting would work at the
   floor and buy nothing but two fewer lines. */
@media (max-width: 1000px) {
  :root {
    --type-scale-ratio-lg: 1.1;
  }
}

@media (max-width: 640px) {
  :root {
    --type-scale-ratio-lg: 1.08;
  }
}

/* Semantics. Both values live in one declaration, so a token cannot be changed
   in light and forgotten in dark. \`light-dark()\` reads whichever the element's
   \`color-scheme\` resolves to, which makes \`data-theme\` below a scheme switch
   rather than a second palette. */
:root {
  /* The system setting decides, unless \`data-theme\` below overrides it. Never
     pin this to one scheme: that is the state the theme choice cannot express,
     because "follow the system" then has nothing left to fall back to. */
  color-scheme: light dark;

  --color-bg: light-dark(#ffffff, var(--charcoal-800));
  --color-surface: light-dark(var(--charcoal-50), var(--charcoal-900));
  /* Same white as --color-bg in light, and that is why it must exist: nothing
     tells the page apart from what lies on it until dark does. Naming it later
     would mean finding all of them again. Depth still reads as "lighter is
     nearer", so in dark the tub sinks to 900 and this rises to 700. */
  --color-surface-raised: light-dark(#ffffff, var(--charcoal-700));
  /* A plane sunk *inside* a card — the version's data on the doklad, and whatever opens
     inside a card next. Added 13 Aug 2026 with 7l, which wanted a step darker than
     --color-surface: two per cent against white is not a second plane, and the panel carries
     a table with a header of its own. In dark it lands on the same value as --color-surface,
     which is fine — the two are different roles, and they part where it matters: the card
     above this one is charcoal-700, so both have to sink below it. */
  --color-surface-sunken: light-dark(var(--charcoal-100), var(--charcoal-900));
  --color-row-hover: light-dark(var(--charcoal-50), var(--charcoal-700));
  --color-hover-quiet: light-dark(rgba(26, 29, 36, 0.05), rgba(248, 250, 251, 0.07));
  /* The fill of a control with a panel standing open under it: the head's "Další akce" and
     a row's "⋯", and nothing else — an ordinary secondary has no open state to draw.

     A step **away** from the surface the control lies on, never "darker": in light it darkens,
     in dark it lightens, so the ladder rest → hover → open keeps its order in both. It is not
     the hover a shade louder — hover is quiet and stays quiet, and the two never add up.
     \`Řádek tabulky → Spouštěč menu\`. */
  --color-control-open: light-dark(var(--charcoal-200), var(--charcoal-650));
  --color-overlay: light-dark(rgba(23, 25, 28, 0.35), rgba(6, 7, 9, 0.62));

  --color-text: light-dark(var(--charcoal-800), var(--charcoal-50));
  --color-ink-soft: light-dark(var(--charcoal-500), var(--charcoal-400));
  --color-ink-faint: light-dark(var(--charcoal-400), var(--charcoal-500));
  /* Dark's accent is violet-400, on which white falls under 2.5:1. Without a
     token for it, dark breaks the primary button — the one on every screen. */
  --color-on-accent: light-dark(#ffffff, var(--charcoal-900));

  --color-divider: light-dark(var(--charcoal-200), var(--charcoal-650));
  /* Field and button borders sit one step darker than the divider line, so an
     input reads as an edge rather than as a rule across the page. */
  --color-line-control: light-dark(var(--charcoal-250), var(--charcoal-600));

  --color-accent: light-dark(var(--violet-600), var(--violet-400));
  --color-accent-100: light-dark(var(--violet-100), var(--violet-950));
  --color-accent-200: light-dark(var(--violet-300), var(--violet-800));
  --color-accent-600: light-dark(var(--violet-700), var(--violet-300));
  /* -700 is pressed, -800 is text on an accent fill. They land on the same step
     in both schemes; they stay apart because they are two roles that may part. */
  --color-accent-700: light-dark(var(--violet-800), var(--violet-200));
  --color-accent-800: light-dark(var(--violet-800), var(--violet-200));
  /* Separate from --color-accent so the ring can be strengthened without moving
     the accent of the whole app. */
  --color-focus: light-dark(var(--violet-600), var(--violet-400));

  --color-accent-2: light-dark(var(--rose-600), var(--rose-400));
  --color-accent-2-100: light-dark(var(--rose-100), var(--rose-950));
  --color-accent-2-200: light-dark(var(--rose-300), var(--rose-800));
  /* Same value as --color-danger-ink in both schemes, and kept apart for the
     same reason violet keeps -700 from -800: pressed and text-on-a-fill are two
     roles that may part. A destructive button should not read a token named
     after the ink of an error sentence. */
  --color-accent-2-700: light-dark(var(--rose-800), var(--rose-300));
  --color-accent-2-800: light-dark(var(--rose-800), var(--rose-300));

  /* The neutral alias, which is also how grey states are painted — grey is not
     a state but the absence of one, so it has no quartet and, deliberately, no
     \`solid\`: a coloured state has a filled dot because it is reporting
     something, and a grey tag has nothing to report. */
  --color-neutral-100: light-dark(var(--charcoal-100), var(--charcoal-700));
  --color-neutral-200: light-dark(var(--charcoal-200), var(--charcoal-650));
  --color-neutral-300: light-dark(var(--charcoal-300), var(--charcoal-600));
  --color-neutral-700: light-dark(var(--charcoal-600), var(--charcoal-300));
  --color-neutral-800: light-dark(var(--charcoal-700), var(--charcoal-100));

  /* Four roles per state, because four is what a banner and a tag already use:
     the fill, its edge, the text on it, and the solid dot. Fewer would send a
     screen back to the ramp for the fifth. */
  --color-ok-fill: light-dark(var(--emerald-100), var(--emerald-950));
  --color-ok-line: light-dark(var(--emerald-600), var(--emerald-800));
  --color-ok-ink: light-dark(var(--emerald-800), var(--emerald-300));
  --color-ok-solid: light-dark(var(--emerald-600), var(--emerald-300));
  --color-warn-fill: light-dark(var(--amber-100), var(--amber-950));
  --color-warn-line: light-dark(var(--amber-600), var(--amber-800));
  --color-warn-ink: light-dark(var(--amber-800), var(--amber-300));
  --color-warn-solid: light-dark(var(--amber-600), var(--amber-300));
  --color-danger-fill: light-dark(var(--rose-100), var(--rose-950));
  --color-danger-line: light-dark(var(--rose-300), var(--rose-800));
  --color-danger-ink: light-dark(var(--rose-800), var(--rose-300));
  --color-danger-solid: light-dark(var(--rose-600), var(--rose-400));
  --color-info-fill: light-dark(var(--azure-100), var(--azure-950));
  --color-info-line: light-dark(var(--azure-600), var(--azure-800));
  --color-info-ink: light-dark(var(--azure-600), var(--azure-300));
  --color-info-solid: light-dark(var(--azure-600), var(--azure-300));

  /* \`notice\`, not \`toast\` — the role, not the component that happens to use it
     today. The one surface that does not invert: it is dark on a light page by
     choice, and flipping it would fire a white panel at someone who did not ask
     for it. It separates itself with an edge instead, which light has no need
     of. The ink is the only value equal in both schemes, and that is correct. */
  --color-notice-bg: light-dark(var(--charcoal-800), var(--charcoal-700));
  --color-notice-ink: var(--charcoal-50);
  --color-notice-line: light-dark(transparent, var(--charcoal-650));

  /* Charcoal at 6–14% is invisible on a dark page; a shadow has to reach for
     black there to still read as depth. */
  --shadow-sm: 0 1px 2px light-dark(rgba(23, 25, 28, 0.06), rgba(0, 0, 0, 0.5));
  --shadow-md: 0 4px 14px light-dark(rgba(23, 25, 28, 0.08), rgba(0, 0, 0, 0.55));
  --shadow-lg: 0 18px 44px light-dark(rgba(23, 25, 28, 0.14), rgba(0, 0, 0, 0.62));
}

[data-theme="light"] {
  color-scheme: light;
}

[data-theme="dark"] {
  color-scheme: dark;
}

* {
  box-sizing: border-box;
}

/*
 * \`sm\`, not \`md\`: 04 describes \`md\` as the page's opening sentence rather than the
 * body default, and puts the app's inherited size on \`sm\`.
 *
 * Family, size and leading separately rather than the \`font:\` shorthand, which cannot
 * carry a \`calc()\` size.
 */
body {
  margin: 0;
  background: var(--color-bg);
  color: var(--color-text);
  font-family: var(--font-body);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-sm);
  -webkit-font-smoothing: antialiased;
}

h1, h2, h3, h4, h5 {
  letter-spacing: var(--tracking-tight);
}

/* Amounts, dates and invoice numbers must never wrap — "6 570,00 Kč" broken
   over three lines is unreadable. Tabular figures keep columns aligned.

   Figures in the body face, not a family — \`--font-mono\` above is the family, and
   the two have nothing to do with each other. Named for what it does, because a name
   suggesting a monospaced face is one somebody reaches for and gets neither the
   family nor an error. Design's own page calls it \`.num\`. */
.num {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
`
