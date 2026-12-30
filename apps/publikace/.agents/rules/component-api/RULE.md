---
name: component-api
description: |
  What a component asks its caller for, and what it works out itself.

  Trigger for:
  - Designing the props of a new component, in `app/ui/`, `packages/ui/` or beside a controller
  - Adding a prop to an existing component
  - Deciding whether something is one component or several, or one with a `variant`
  - Writing a design system's `vdm-*` class on an element in a page, in any Remix app
  - Styling a `packages/ui` component, or porting a design-system block into one

  DO NOT trigger for:
  - Where the files go, which is `component-files`
  - Domain functions and pure helpers, which are not components
paths:
  - 'apps/{publikace,zadosti,schuzky,portal,ukoly,fakturace}/**/*.tsx'
  - 'packages/ui/**/*.tsx'
---

# Component API

The component names below are invented; they illustrate the shape, not components of the app.

## A design-system component is drawn through the package's component

Every Remix app draws the design system's components through `packages/ui`, never by writing
their `vdm-*` classes by hand in a page. A page that writes the classes picks its own variant,
forgets a part or gives a bare element the browser's look; a component holds the markup in one
place, so a change to how it looks is one change.

```tsx
// bad — the page writes the design system's classes, and the next page writes them differently
<a class="vdm-ribbon vdm-ribbon--warm" href={href}>Nové</a>

// good — the package's component writes them
<Ribbon href={href} tone="warm">Nové</Ribbon>
```

- **No component yet means adding one** to `packages/ui` in the change that needs it. A page never
  writes the classes first, not even once.
- **The element's own attributes pass through** (`rel`, `aria-*`, `data-*`, a `mix`), so a caller
  never falls back to the bare element for one attribute. The class stays the component's.
- **A `mix` places the component** (a margin, a width, its place in the parent's flex or grid),
  and never changes what the design system decides: colour, weight, decoration, a size of text.
  It sets only properties the component's own style leaves alone (§ A package component styles
  itself).
- **A design-system container that styles its own children keeps them bare**: a `<li>` of a list
  the design system draws, an `<a>` its rule colours itself. Writing the component there would
  add the component's look on top of the container's.
- **A part is never restyled from an app.** No `css()` selector on a design-system class
  (`'& .vdm-callout__title'`), and no `style` on a part that changes what the design system sets,
  the spacing between its parts included. That change goes into the package or the design system.
- **The one class an app writes itself is `vdm-sr-only`**, the design system's only utility.
- **The linter holds the rule.** `vdm/no-design-system-class` (`packages/ui/lint/plugin.ts`), on in
  every Remix app and in `packages/ui`, fails on a `vdm-*` class in a string, a template or a
  `css()` selector, modifiers and a class built from the bare prefix included, except `vdm-sr-only`,
  and shows in the editor as it is typed. A `--vdm-*` custom property, a keyframe name a string
  of the file declares, an import path, a comment and a regular expression pass. A site it flags
  is drawn through the package; it is never silenced with a disable comment.
- **An icon is drawn through its component** in `packages/ui/public/icon-<lucide name>/`, never as
  an `<svg>` in place; a new one gets its folder there first. `vdm/no-inline-svg` fails on an
  `<svg>` in JSX anywhere but those folders and the magazine's mark (log 0123).

## A package component styles itself

A component in `packages/ui` carries its look in Remix's `css()`, ported from the design
system's block in `packages/ui/ds/components/bundle.css`, which stays as the reference copy (epic
#1274). All `css()` classes share one cascade layer, `rmx`: between two of them on one element the
heavier selector wins, `:hover` over a plain colour, and at the same weight the one the page
inserted later, never the later in `mix`. So:

```tsx
// bad — a tone as a second class, which wins or loses by insertion order
<span mix={[ribbonStyle, tone === 'warm' ? warmStyle : null]}>Nové</span>

// good — the tone as an attribute, read by a selector in the one style
const ribbonStyle = css({
  borderRadius: 'var(--radius-full)',
  '&[data-tone="warm"]': { '--vdm-ribbon-fill': 'var(--state-pending-bg)' },
})
<span data-tone={tone} mix={[ribbonStyle, mix]}>Nové</span>
```

- **One `css()` per element.** A part on an element of its own (the ribbon's label, its icon)
  has its own `css()`, which reads the custom properties the root's tone sets.
- **A variant or a flag is a data attribute** (`data-tone`, `data-size`, `data-is-new=""`), read
  by a selector in the one style, never a second class. A test asserts the attribute.
- **A component sets no outer layout of its own** — an outer margin, a width, its place in the
  parent. That is the caller's `mix`, which sits beside the style and sets only what the style
  leaves alone. A design-system root's outer margin is not carried over. What sizes the
  component's own box stays in its style: the panel's 224 px, the solo card's 400 px cap,
  and a negative margin that takes back its own tap area (`ParentLink`'s `-10px 0`).
- **What a container sets on it stays in its style**, as a selector on the container: the
  container marks itself with a data attribute named after it (`data-shelf=""`), and the child's
  style reads it, `'[data-shelf] > &': { flex: 'none' }`, nested under the container's
  `@container` query where the design system has one. A container's `css()` that set the same
  property on the child would outrank it, since `& th` weighs more than the child's one class.
- **A default another block takes over goes into `@layer defaults`** inside its own `css()`, where
  one app keeps two blocks on an element on purpose, as Fakturace's buttons do with their tones:
  the layer stands under every other block, whatever the selectors weigh.
- **A component writes no `vdm-*` class.** `ds/components/bundle.css` is not linked
  (`packages/ui/public/styles.css` carries only the tokens, `vdm-sr-only`, the rule for the wrapper
  of a focused message and the forced-colours focus ring), so the class would style nothing, and
  `vdm/no-design-system-class` fails on it.

## Choose the shape in this order

1. **Compound components** — a root and named parts, composed in JSX. The default for anything
   that has parts: a card, a row, a dialog, a field with its label, hint and error.
2. **Props** — when the component has no parts of its own: a few scalar settings, data with a
   shape the component arranges, or one value that has to stay consistent and that composition
   would let the caller break.
3. **A function prop** (a render prop) — when the root owns values the caller's own markup needs
   (the open state, the selected item, an id). The function hands them out where the caller can
   see and use them, instead of the root deciding behind a black box.

Go down the list only for a reason you can name in one sentence.

## Parts are components, not props

A part the caller writes is its own component and its own tag.

```tsx
// bad — the caller describes the card
<NoticeCard title="Poslední změny">…</NoticeCard>

// good — the words stand where they appear
<NoticeCard>
  <NoticeCardTitle>Poslední změny</NoticeCardTitle>
  …
</NoticeCard>
```

**Flat names, not dot notation.** `NoticeCardTitle`, never `NoticeCard.Title`: every part is its
own export in its own folder (`component-files`), so there is no static member to hang it on.

## A different shape is a different root, never a `variant`

Two cards that differ in structure are two roots named by their shape — `WideNoticeCard` and
`CompactNoticeCard` — sharing the parts. No `layout` or `variant` prop that switches the
structure, and no `BaseNoticeCard` wrapper: a prop that switches the structure means every part
has to know which structure it is in. A `variant` that changes only the look of the same markup
(a size, a tone) is a setting, and a prop is right for it.

## Props carry data, children carry content

The line is whether the caller hands over **something with a shape** or **something they
wrote**. A crumb is a `{ href, label }` the component arranges into a trail, so `crumbs` is a
prop. A heading is words in a language, so it goes between tags.

A prop the component puts back on the screen unchanged is a part in disguise. An array stops
being right the moment one item needs its own condition, wrapper or markup: then the items are
parts, written as children.

## Hand values out, do not reach into children

When the caller's markup depends on the root's state, a function prop shows the dependency at the
place it is used.

```tsx
// bad — the list decides how a chosen row looks; the caller cannot see or change it
<ChoiceList isChosenHighlighted items={entries} />

// good — the list owns the choice, the caller renders the row with it
<ChoiceList
  items={entries}
  row={({ entry, isChosen }) => <EntryRow entry={entry} isChosen={isChosen} />}
/>
```

- **Context for the parts of the compound, a function prop for the caller's markup.** A part the
  compound ships reads the root's state through `handle.context.get(Root)`. Markup the caller
  writes gets the values through the function, in plain sight.
- **Never inspect or rewrite children** — no walking `handle.props.children` to inject props or to
  check their type. It breaks as soon as the caller wraps a part.
- **An island's props cross the wire.** A `clientEntry` gets serialized props: data, plain objects,
  arrays and JSX, never a function and never an element carrying `on()` or `ref()`. A function
  prop therefore belongs to a server-rendered component; an island takes data and renders the
  interactive markup itself.

## Never ask the caller for an id

`handle.id` is stable per component instance and exists so callers do not supply one. Anything
needing two elements to agree — `aria-labelledby`, `for`, `aria-describedby`, `popovertarget` —
derives both ends from it, and reaches the other component through context:
`handle.context.set()` in the parent's setup, `handle.context.get(Parent)` in the child's render.
The reference is the Handle and Context sections of `node_modules/remix/src/component/README.md`.

```tsx
export function NoticeCard(handle: Handle<NoticeCardProps, NoticeCardContext>) {
  let titleId = `notice-card-title-${handle.id}`
  handle.context.set({ titleId })

  return () => <section aria-labelledby={titleId}>{handle.props.children}</section>
}
```

Where a natural key exists, take it as an optional prop instead: a key the page already reaches
the element by, such as the key of a server's error that the page focuses, or the one the runtime
pairs a server-drawn field by when a message appears above it (`Field`'s `id`, written as
`data-rmx-key` too). A form field's `name` is no such key, since two forms on one page, or two repeated groups in one form, share it.

This is what decides compound against a `title` prop. A `<section>` is `generic` in the
accessibility tree until something names it, so two elements have to agree on one string for the
card to be a landmark. A caller who writes neither cannot get it wrong.

## The TSDoc sits on the component

Above the exported function, not above the `css()` block over it — a docblock on a style constant
is not what a caller sees on hover. The style keeps its own line comment when it has something to
say. `../comments/RULE.md` governs what goes in either.

## Export what a caller reaches for

`NoticeCardTitle` is a few lines and earns its export: the alternative is every caller writing
`<h2 id={…}>` and pairing the id by hand. A part with no caller is not an API.

## Verify the markup, not the JSX

An unnamed landmark, an `aria-labelledby` pointing at nothing, a `for` that misses — all typecheck
and render. The accessibility tree of the rendered page reports the role and name a screen reader
gets, which is where the pairing is observable: read it in the Browser pane over `pnpm app:fake`,
or with `Accessibility.getFullAXTree` over the DevTools protocol.
