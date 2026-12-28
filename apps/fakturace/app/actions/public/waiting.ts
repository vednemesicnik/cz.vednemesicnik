/**
 * What the app does while it is waiting for the server, and what it refuses to do twice.
 *
 * Both halves of `9g`'s note of 27 Aug 2026, and they are here together because they are the
 * same fact seen twice: *„opakované odeslání téhož formuláře se zahazuje, dokud čekání trvá"*
 * — the wait that draws the line is the wait that swallows the second click.
 *
 * ## Why anything is drawn at all
 *
 * Measured in Chromium on 28 Aug 2026, over `Page.frameStartedLoading` — the signal the tab
 * throbber hangs on. An intercepted navigation is reported as loading for the whole of its
 * handler; a bare `fetch` is not reported at all. So the browser does draw something for
 * every click in this app, and will go on drawing it for a frame navigation too, because
 * `@remix-run/component` routes a targeted form through the Navigation API as well. What it draws is
 * a throbber in the tab strip — *„ve své liště, mimo naši stránku"* — while on the page
 * itself 200–800 ms pass with nothing at all. That is what the line answers.
 *
 * ## Why 300 ms
 *
 * *„Do 300 ms se nekreslí nic: rychlá odpověď se stihne dřív, a poblikávání ukazatele u
 * každého kliknutí je horší než ticho."* An indicator that appears and vanishes is noise
 * about a wait that never happened.
 */

const WAITING_DELAY_MS = 300

/**
 * How many frame resolutions are in flight.
 *
 * A count rather than a flag because the second one must not restart the delay, and the first
 * one to finish must not put the line away while the other is still asking. One count for the
 * app rather than one per line: two regions waiting at once share the delay the first started
 * and light the first one's line, which is a wrong place for a wait rather than a missing mark.
 */
let resolving = 0
let delay: ReturnType<typeof setTimeout> | undefined

/**
 * How many of those waits are a frame resolving, which is what the repeat-submission guard asks
 * about. A wait that only draws the line — an island's own request — is not one: it holds no
 * submission, and a save pressed during it is a different act, not a second press.
 */
let holding = 0

/**
 * The line while it is being drawn, and `null` whenever it is not.
 *
 * Held from the mark to the unmark and never across anything else: a frame update diffs the
 * document, and a node kept past that is a node the page may no longer contain. Between those
 * two moments there is no diff — the render happens after the answer, and the answer is what
 * puts the line away.
 */
let marked: Element | null = null

/** The form whose submission was let through last. See {@link dropRepeatSubmissions}. */
let submitted: HTMLFormElement | undefined

/**
 * Draws the line, once the answer is late, until the returned function is called.
 *
 * Called by `resolveFrame` around its `fetch`, which is the one place in the app every frame
 * goes through — design says so by name — and by an island whose own request rewrites a region
 * that is not a frame, such as *Načíst z ARES* over the Odběratel block (`9c/5`).
 *
 * @param target The name of the frame being resolved, or nothing for the whole page.
 * @param options `holdsSubmissions: false` for a wait that is not a submission, so the form it
 *   sits in can still be sent while it lasts.
 * @returns The end of this wait. Safe to call more than once.
 */
export function beginWaiting(
  target?: string,
  options: { holdsSubmissions?: boolean } = {},
): () => void {
  let holds = options.holdsSubmissions !== false
  if (holds) holding++

  if (resolving === 0) {
    delay = setTimeout(() => {
      marked = lineFor(target)
      marked?.setAttribute('data-waiting', '')
    }, WAITING_DELAY_MS)
  }
  resolving++

  let ended = false
  return () => {
    if (ended) return
    ended = true

    if (holds) holding--
    resolving--
    if (resolving > 0) return

    clearTimeout(delay)
    delay = undefined
    marked?.removeAttribute('data-waiting')
    marked = null
  }
}

/**
 * The line belonging to what is changing: the frame that names it, or the document.
 *
 * *„Linka je horní hrana toho kusu obrazovky, který se mění"* — a frame carries its name as
 * the address of its own line, and the window's line carries the empty one. A frame that draws
 * none falls back to the window's, which is a coarser place for the mark and never a missing
 * one.
 *
 * Read out of the attribute rather than matched by a selector: a name goes into an attribute
 * selector as a quoted string, where `CSS.escape` escapes for an identifier instead and turns
 * a name beginning with a digit into a literal that matches nothing.
 */
function lineFor(target: string | undefined): Element | null {
  let address = target ?? ''
  let fallback: Element | null = null

  for (let line of document.querySelectorAll('[data-waiting-line]')) {
    let name = line.getAttribute('data-waiting-line')
    if (name === address) return line
    if (name === '') fallback = line
  }

  return fallback
}

/**
 * Drops a second submission of a form whose first one is still in the air.
 *
 * Nothing about the button changes: `04 Navigace a hlášky` draws no waiting button and is not to start.
 * The press simply does not become a request, which is the whole of the promise — two clicks
 * on *Označit zaplacenou* must not record two payments, and today they do, because the second
 * submission's navigation aborts the first one's fetch long after the server has read it.
 *
 * **The guard reads live state rather than keeping its own.** A flag set here and cleared
 * somewhere else is a flag that survives a submission which never navigated, and that form
 * could then never be sent again. So the question asked at the second press is whether
 * anything is in flight *right now*: a frame resolution, or a navigation the runtime has
 * committed and not yet finished. `submitted` only says which form, never whether.
 *
 * Registered before `run()`, so it goes first and the runtime never records a pending
 * submission for a press that is being thrown away.
 */
export function dropRepeatSubmissions(): void {
  document.addEventListener(
    'submit',
    (event) => {
      let form = event.target
      if (!(form instanceof HTMLFormElement)) return

      if (form === submitted && isWaiting()) {
        event.preventDefault()
        return
      }

      submitted = form
    },
    { capture: true },
  )
}

/** Whether a submission — a frame resolving or a committed navigation — is still in the air. */
function isWaiting(): boolean {
  return holding > 0 || window.navigation.transition !== null
}
