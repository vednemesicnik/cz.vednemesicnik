/**
 * The one screen in the app that is asked a question on the way out, and the wiring that lets
 * it be asked at all.
 *
 * `9g` draws the boundary and both halves of it matter here: *„Odchod z formuláře,
 * který se sám neukládá a drží čekající změny, dialog naopak dostává — dnes jediný: editace
 * vystavené faktury."* Everywhere else — the koncept above all — leaving is lossless because the
 * form writes itself, and a window asking about a decision already made is the fault that
 * teaches people to click windows away unread.
 *
 * ## Why this is not the island's own listener
 *
 * The same reason `dropRepeatSubmissions` is registered here rather than where it is used:
 * listeners run in the order they were added, and `run()` adds the runtime's own `navigate`
 * listener, which commits the entry inside `intercept()`. An island hydrates after `run()`, so
 * its listener would be arguing with a navigation already under way. Registered before it, this
 * one can still say no.
 *
 * What it does not do is decide anything. It holds no state about the screen and knows nothing
 * about changes; it asks whoever put themselves forward, and cancels only if that side says the
 * question is now on screen.
 */

/**
 * Whether the screen is taking the exit over — it has drawn its question and the navigation
 * should not happen.
 *
 * @param destination The address the person was heading for, so it can be gone to afterwards.
 */
type Asking = (destination: string) => boolean

let asking: Asking | null = null

/** Registered from `entry.ts` before `run()`. */
export function guardLeaving(): void {
  window.navigation.addEventListener('navigate', (event) => {
    /* A navigation that cannot be cancelled — a reload the browser owns, a traversal already
       committed — is not one to ask about; the alternative is a question nobody can answer. */
    if (asking === null || !event.cancelable) return

    if (asking(event.destination.url)) event.preventDefault()
  })
}

/**
 * Puts a screen forward as the one that answers for its own exit, and takes it back again.
 *
 * One at a time: only one screen is on the page, and an asker left behind by a screen that is
 * gone would speak for the one that replaced it.
 */
export function askBeforeLeaving(next: Asking | null): void {
  asking = next
}
