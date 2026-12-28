import { css } from 'remix/component'

import { bannerStyle } from '../public/banner.ts'

/**
 * The one banner on a screen that a browser module can raise.
 *
 * `9g` gives the banner to what blocks and stays blocking, and the note *První natažení karty*
 * puts one of those cases in the browser's hands: *„když otázka nedorazí, karta se neotevře a
 * hláška se kreslí tam, kde člověk zůstal stát — banner na té obrazovce, ne prázdná karta a ne
 * celá stránka."* Every other banner in the app is a slot the server fills from data it has;
 * this one is for what only the browser finds out.
 *
 * ## Why the server draws a box that is empty almost always
 *
 * The alternative is a browser module building a `<div>` and a `<style>` at runtime, which puts
 * one of the app's drawings outside the design tokens and outside `css()`. Rendered here it is a
 * component like any other, and `app/actions/public/screen-banner.ts` only ever writes the
 * sentence and clears `hidden` — the same division `waiting-line/component.tsx` keeps one layer
 * down.
 *
 * ## Why the live region is the wrapper and not the box
 *
 * A `role="alert"` that arrives on the page at the same moment as its text is announced
 * unreliably; one that is already in the accessibility tree and then receives text is not. So the
 * region is the outer element, which carries no styling and therefore no height, and the box
 * inside it is what appears. `assertive` is the right urgency by the same table that reserves it
 * for a network drop: the act the person asked for did not start.
 *
 * ## Where it stands
 *
 * Under the head and above the content, which is `Layout`'s job — except on a screen with tabs,
 * where `9g` puts it *„pod nimi, ne mezi nadpisem a záložkami"* so the strip and the heading stay
 * one block that does not move. Such a screen draws this itself and tells `Layout` it has.
 */

/* The gap `Layout` gives its own banner row. `bannerStyle` carries no margin on purpose — where
   a banner sits belongs to whoever draws it — so the spacing is added here rather than there. */
const gapStyle = css({ marginBottom: '18px' })

/**
 * `data-screen-banner` is the address, written again in `app/actions/public/screen-banner.ts`,
 * which is the only thing that ever fills it. Two literals rather than a shared constant, the way
 * `data-waiting-line` is: a browser module may not import a `.tsx` at all, because the asset
 * server hands over only what sits inside a `public/` directory, so a shared constant would need
 * a third module to live in.
 *
 * No props. It is the same slot on every screen and there is nothing for a caller to have an
 * opinion about — not even the words, which belong to whatever raises it.
 */
export function ScreenBanner() {
  return () => (
    <div role="alert">
      <p data-screen-banner hidden mix={[bannerStyle, gapStyle]} />
    </div>
  )
}
