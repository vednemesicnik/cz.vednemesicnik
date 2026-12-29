/**
 * The banner on the screen the reader is standing on, put up and taken down from the browser.
 *
 * `9g`, in the note *První natažení karty*: *„když otázka nedorazí, karta se neotevře a hláška se
 * kreslí tam, kde člověk zůstal stát — banner na té obrazovce, ne prázdná karta a ne celá
 * stránka."* It shares the place with *Data se nepodařilo obnovit* and not the case — *„to sdílí
 * místo, ne případ"*: there the data on screen is stale, here the act did not happen. That is why
 * the sentence written here says nothing about whether the screen is current.
 *
 * The box is `app/ui/screen-banner/component.tsx`, which the server renders empty on every
 * screen. What is written here is the sentence and the shown state, and nothing else: a module
 * that built the element would put one of the app's drawings outside `css()` and outside the
 * tokens.
 *
 * ## It goes away by itself
 *
 * There is no way to close it, because `9g` makes closability the failed download's named
 * exception — *„Dva rozdíly proti ostatním bannerům jsou úmyslné a jinde se neopakují."* Two
 * things take it down instead: the next attempt, which calls {@link lowerBanner} before it asks,
 * and any frame navigation, which diffs the server's empty element back over it.
 */

/** The one box per screen. `screen-banner/component.tsx` writes this attribute too. */
function box(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-screen-banner]')
}

/**
 * Says what failed, on the screen the act was chosen from.
 *
 * Silently does nothing where the screen draws no box, which is the right failure for the same
 * reason `flashToast` takes a missing session that way: a message nobody sees is a smaller loss
 * than an act that throws on its way to reporting one.
 */
export function raiseBanner(message: string): void {
  let element = box()
  if (element === null) return

  element.textContent = message
  element.hidden = false
}

/** Takes it down and empties it, so nothing is left for the live region to announce twice. */
export function lowerBanner(): void {
  let element = box()
  if (element === null) return

  element.hidden = true
  element.textContent = ''
}
