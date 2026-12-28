import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/**
 * The one mark in the app for *„čekáme na server"* — a background refresh, a partial update
 * and a confirmed dialog all get this one and nothing else. `9g` card 3 draws it over a
 * refreshing card, and `04 Navigace a hlášky.dc.html` holds its three states as the spec *Linka čekání*.
 *
 * ## Where it stands is one rule, not a list of cases
 *
 * *„Linka je horní hrana toho kusu obrazovky, který se mění. Když se mění celá stránka, je tou
 * hranou horní hrana okna."* So it is drawn by whoever owns the changing place, in two modes:
 * a region with an address of its own passes its `frame` and gets the edge inside its own box,
 * and the document passes none and gets the bar across the window. `waiting.ts` marks whichever
 * of them the frame being resolved belongs to.
 *
 * ## Why the frame's mode keeps its three pixels
 *
 * The spec's idle card draws `<div style="height:3px"></div>` — the space kept and nothing
 * painted — so the content below it does not jump three pixels down the first time an answer is
 * slow. The window's mode is `fixed` and reserves nothing either way.
 *
 * ## Why the server draws an element that is invisible almost always
 *
 * The alternative is a browser module building a `<div>` and a `<style>` at runtime, which
 * puts one of the app's drawings outside the design tokens and outside `css()`. Rendered here
 * it is a component like any other, and `waiting.ts` only ever sets an attribute on it —
 * which is also why every state lives in **one** `css()` block: each block is its own cascade
 * layer, so a second block could not override the first by specificity.
 *
 * ## Why the bar never stands still
 *
 * Nobody knows how long the wait is, so there is no share of it to report. The bar travels,
 * and where motion is refused it fills the track instead — *„nikdy nezůstává stát na 42 %:
 * kdo si vypíná pohyb, nemá za to platit nepravdivým procentem."* A bar parked partway along
 * is a progress indicator, and it would be one that lies.
 */
const lineStyle = css({
  height: '3px',
  overflow: 'hidden',

  /*
   * The window's mode, told from the frame's by an empty address. Over the dialog's backdrop,
   * which is 40: a confirmation is exactly when the wait is longest and the page under it is
   * switched off.
   */
  '&[data-waiting-line=""]': {
    display: 'none',
    insetInline: 0,
    position: 'fixed',
    top: 0,
    zIndex: 50,
  },

  '&[data-waiting-line=""][data-waiting]': { display: 'block' },

  '&[data-waiting]': { background: 'var(--color-surface-sunken)' },

  /* `translateX` is a share of the bar's own width, so 42 % of the track travels from just
     off the left edge to just past the right one: -100 % → 238 %. */
  '&[data-waiting]::after': {
    animation: 'waiting-line 1.1s ease-in-out infinite',
    background: 'var(--color-accent)',
    content: '""',
    display: 'block',
    height: '100%',
    width: '42%',
  },

  '@keyframes waiting-line': {
    from: { transform: 'translateX(-100%)' },
    to: { transform: 'translateX(238%)' },
  },

  '@media (prefers-reduced-motion: reduce)': {
    '&[data-waiting]::after': { animation: 'none', opacity: 0.45, width: '100%' },
  },
})

/**
 * `data-waiting-line` is the address and `data-waiting` is the state, and both are written
 * again in `app/actions/public/waiting.ts`, which is the only thing that ever sets the second
 * one. Two literals rather than a shared constant, the way `data-menu` is written twice in
 * `../row-actions.tsx`: a browser module may not import a `.tsx` at all, because the asset
 * server hands over only what sits inside a `public/` directory, so a shared constant would
 * need a third module to live in.
 *
 * `frame` is the name of the frame this line belongs to, which is the same name its owner
 * hands `<Frame>` — a natural key rather than an id the caller has to invent. The document's
 * line passes none, and the empty address is what tells the two modes apart in CSS.
 */
export function WaitingLine(handle: Handle<{ frame?: string }>) {
  return () => <div data-waiting-line={handle.props.frame ?? ''} mix={lineStyle} />
}
