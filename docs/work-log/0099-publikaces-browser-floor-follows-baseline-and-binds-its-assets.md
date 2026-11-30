# 0099. Publikace's browser floor follows Baseline and binds its assets

- Date: 2026-11-30
- Issues: #1155

## Context

`apps/publikace/.browserslistrc` listed six fixed versions (Firefox 121, Safari 17.5, …). They
were raised by hand whenever a feature needed it, most recently for `:has()` in #1156. Its
comment named files that never existed (`app/ui/tokens.ts`, `app/browser-support.ts`). Nothing
read the file either: `createAssetServer` in `app/assets.ts` got no `target`. The floor was a
promise kept by reading. The issue asked for a floor of modern browsers that moves by itself,
with a browser at most two years old as the guide.

## Outcome

The floor is the browserslist query `baseline widely available with downstream`: every feature
that has been in all engines for 30 months, plus Samsung Internet. On this date it gives Chrome
and Edge 125, Firefox 126, Safari and iOS 17.5 and Samsung 27. It moves whenever caniuse-lite
and baseline-browser-mapping move in the lockfile.

`app/browser-target.ts` resolves the query when the app starts and passes it to the asset
server as `target`. The islands and the design system's stylesheet are compiled for it, in
development too. The `css()` mixes, written into the page during SSR, pass through no
compiler.

The rule for code (`.agents/rules/css-before-js/RULE.md`): a feature that every browser of the
floor supports, by the versions `modern-web-guidance` lists, needs no `@supports`. One that
some lack takes the fallback that skill gives. The Baseline label alone does not decide it.
Popover is still *newly available* because iOS fixed light dismiss only in 18.3, but every
browser of the floor opens a manual popover. So the wait line goes into the top layer with no
guard.

## What follows

- The floor moves with a lockfile update and no edit. Compiled assets change at that deploy,
  so a dependency update can change served CSS: so far only vendor prefixes, added or dropped.
- Anchor positioning and invoker commands are not in the floor. `action-menu`, the settings
  "⋯" (`<details>`) and `menu-button` keep their workarounds until they are.
- Revisit when Baseline's 30 months hold back a feature the newsroom needs, or when the
  browsers people actually use (a messenger's in-app browser on iOS) turn out older than the
  floor.

## Turned down

- **`last 2 years`** (Chrome 132, Firefox 134, Safari 18.2). Safari 18 ships only for macOS
  Ventura and later, so a Mac that stops at Monterey would fall below the floor. And 18.2
  brings nothing the code needs. The cost is half a year past the two-year guide.
- **Plain `baseline widely available`**. It leaves Samsung Internet out.
- **Keeping the floor by reading.** A comment cannot catch syntax or a missing prefix, and the
  asset server already had the option.
