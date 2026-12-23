import type { Handle } from 'remix/component'
import { clientEntry, ref } from 'remix/component'

import { DIALOG_CANCEL_ATTRIBUTE } from '../dialog-cancel-mark.ts'
import type { DialogOpener, DialogTrail, ReturnCandidate } from '../dialog-opener.ts'
import {
  DIALOG_TRAIL_KEY,
  isPageOfApp,
  isFollowedHere,
  openerOf,
  readTrail,
  returnTarget,
} from '../dialog-opener.ts'
import { MARKED, showWhole } from '../marked-block.ts'

const DIALOG = '[data-dialog]'

function trail(): DialogTrail {
  return readTrail(sessionStorage.getItem(DIALOG_TRAIL_KEY))
}

function keep(changes: Partial<DialogTrail>): void {
  sessionStorage.setItem(DIALOG_TRAIL_KEY, JSON.stringify({ ...trail(), ...changes }))
}

function rememberLink(event: MouseEvent): void {
  let link = (event.target as Element | null)?.closest?.('a[href]')
  if (!(link instanceof HTMLAnchorElement)) return
  let isHere = isFollowedHere(event, {
    hasDownload: link.hasAttribute('download'),
    target: link.target,
  })
  if (!isHere) return
  let isInDialog = link.closest(DIALOG) !== null
  if (isInDialog && link.hasAttribute(DIALOG_CANCEL_ATTRIBUTE)) {
    /* A click with no pointer behind it, Enter or the Esc of `DialogDismiss`. */
    keep({ closing: { isKeyboard: event.detail === 0 } })
  } else if (isPageOfApp(link.href, location.href)) {
    leadOn(isInDialog ? {} : { opener: openerFrom(link, link.href) })
  }
}

function rememberForm(event: SubmitEvent): void {
  let form = event.target as HTMLFormElement
  if (event.defaultPrevented) return
  let address = addressOfForm(form)
  let isInDialog = form.closest(DIALOG) !== null
  leadOn(isInDialog ? {} : { opener: address === null ? null : openerFrom(form, address) })
}

/** A step to the next page that closes no dialog, also while _Zrušit_ still waits for its page. */
function leadOn(changes: Partial<DialogTrail>): void {
  keep({ closing: null, isLedOn: true, ...changes })
}

function openerFrom(control: Element, address: string): DialogOpener {
  return {
    address,
    isInMenu: control.closest('details') !== null,
    windowTop: window.scrollY,
  }
}

/** Where a form that only asks for a page leads, without its fields; `null` for a write. */
function addressOfForm(form: HTMLFormElement): string | null {
  /* The attributes, since a field named `action` or `method` hides the property. */
  let method = form.getAttribute('method')?.toLowerCase() ?? 'get'
  return method === 'get' ? new URL(form.getAttribute('action') ?? '', location.href).href : null
}

/** The links and the forms of the page that lead to `address`. */
function controlsTo(address: string): ReturnCandidate<HTMLElement>[] {
  let controls: ReturnCandidate<HTMLElement>[] = []
  for (let element of document.querySelectorAll<HTMLElement>('a[href], form')) {
    let isForm = element instanceof HTMLFormElement
    let leadsTo = isForm
      ? addressOfForm(element as HTMLFormElement)
      : (element as HTMLAnchorElement).href
    if (leadsTo !== address) continue
    let control = isForm
      ? element.querySelector<HTMLElement>('button:not([type="button"])')
      : element
    let menu = element.closest('details')
    let button = menu?.querySelector<HTMLElement>('summary') ?? null
    controls.push({
      isInMenu: menu !== null,
      target: [control, button].find((candidate) => candidate?.checkVisibility()) ?? null,
    })
  }
  return controls
}

/** The page's heading, which takes the focus while it has it and is no stop of Tab after. */
function focusableHeading(): HTMLElement | null {
  let heading = document.querySelector<HTMLElement>('main h1')
  if (heading !== null && !heading.hasAttribute('tabindex')) {
    heading.tabIndex = -1
    heading.addEventListener('blur', () => heading.removeAttribute('tabindex'), { once: true })
  }
  return heading
}

/** Whether the page that stands put the focus somewhere itself, as after a change. */
function hasOwnFocus(): boolean {
  let focused = document.activeElement
  return (focused !== null && focused !== document.body) || document.querySelector(MARKED) !== null
}

/** The page stands, and only a dialog leaves a trail, with the opener that led to it. */
function rest(opener: DialogOpener | null): void {
  if (document.querySelector(DIALOG) === null) sessionStorage.removeItem(DIALOG_TRAIL_KEY)
  else keep({ closing: null, isLedOn: false, opener })
}

/** A page stands: after a closed dialog it gets the focus back. */
function settle(left: DialogTrail = trail()): void {
  let { closing, opener } = left
  rest(openerOf(left, location.href))
  if (closing === null || document.querySelector(DIALOG) !== null || hasOwnFocus()) return
  let control = opener === null ? null : returnTarget(opener, controlsTo(opener.address))
  let target = control ?? focusableHeading()
  if (target === null) return
  target.focus({ focusVisible: closing.isKeyboard, preventScroll: true })
  if (opener !== null && control !== null) {
    window.scrollTo({ behavior: 'instant', top: opener.windowTop })
  } else if (closing.isBack === true || location.hash !== '') {
    /* The browser has put the window where it stood, or at the place the address names, which the
       heading would take to the top. */
    return
  }
  showWhole(target)
}

/** Whether a page without a dialog was reached from one by a step no link or form of it made. */
function isBackFromDialog(): boolean {
  let { isLedOn, opener } = trail()
  return opener !== null && !isLedOn
}

/** The same on a page loaded whole, where nothing else tells that Back led here from a dialog. */
function settleLoaded(): void {
  let [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  let isBack = entry?.type === 'back_forward' && isBackFromDialog()
  settle(isBack ? { ...trail(), closing: { isBack: true } } : trail())
}

/**
 * Gives the focus back once a dialog is closed: to the link or the button that opened it, to the
 * „⋯“ whose item did, and to the page's heading when neither is on the page, as after a dialog
 * opened by its address. The window goes back to where it stood, and further only when the control
 * would be out of sight there. `AppShell` draws it, so every page a dialog stands over has it.
 *
 * A dialog is a page at its own address, so closing it is a page change like any other, after which
 * the browser puts the focus on what the server marked with `autofocus`, or on `<body>`. The server
 * cannot tell what opened the dialog, and a cancelled dialog changed nothing to mark. A saved one
 * keeps its focus where its page puts it.
 *
 * What opened the dialog is kept in `sessionStorage`, because some dialogs are opened by loading a
 * whole page (`data-rmx-document`), and so is every page in a browser without the Navigation API.
 * Steps inside the dialog, a search or a refused form, leave it as it is.
 */
export const DialogReturn = clientEntry(import.meta.url, function DialogReturn(handle: Handle) {
  let latest: Promise<AbortSignal> | null = null

  if (typeof window !== 'undefined') {
    let { signal } = handle
    /* Bubbling on `document`, after the page's own handlers, one of which may have cancelled it. */
    document.addEventListener('click', rememberLink, { signal })
    document.addEventListener('submit', rememberForm, { signal })
    window.addEventListener(
      'rmx:navigation',
      (event) => {
        if (event.frameTarget !== undefined || event.finished === latest) return
        let finished = event.finished
        latest = finished
        /* The browser's Back closes a dialog too, also one loaded whole: Safari then brings this
           page back from its cache and reports the change here. */
        let isFromDialog = document.querySelector(DIALOG) !== null || isBackFromDialog()
        if (event.navigationType === 'traverse' && isFromDialog) {
          keep({ closing: { isBack: true } })
        }
        /* `finished` comes after the browser's own move of the focus, and in Safari after the
           runtime has done with the window's position. */
        finished.then(
          (stopped) => {
            /* A stopped change leaves its marks: the next step writes its own over them, and may
               have done so already by loading a whole page. */
            if (latest !== finished || stopped.aborted) return
            if (!signal.aborted) settle()
            /* The new page has no shell, so no dialog closes on it. */
            else if (trail().closing !== null) keep({ closing: null })
          },
          () => {
            /* The same page stands, though the address may already be the next one's. */
            if (latest === finished) rest(trail().opener)
          },
        )
      },
      { signal },
    )
  }

  /* A page loaded whole stands once the island runs. */
  return () => <span hidden mix={ref(() => settleLoaded())} />
})
