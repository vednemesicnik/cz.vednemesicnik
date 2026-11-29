import type { Handle, NavigationEvent } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

import {
  delayLeft,
  isRepeat,
  OWN_WAIT_ATTRIBUTE,
  PAGE_CHANGE_STATUS_ATTRIBUTE,
  type PageChange,
  WAITING_ANNOUNCEMENT,
} from '../page-change.ts'

/*
 * The line stands in the top layer, so that it is above the phone's menu, a modal `<dialog>`
 * (`32a`). The wrapper is a manual popover with the browser's own popover box taken away; the
 * line inside it is the design system's `.vdm-waitline--window`, fixed to the window's top edge.
 * Hidden until it is open, in a rule an engine without popovers (below the floor's Firefox 125)
 * drops, so there the line never stands over a page that is not loading.
 */
const layerStyle = css({
  '&:popover-open': { display: 'block' },
  background: 'transparent',
  border: 0,
  display: 'none',
  inset: '0 0 auto',
  margin: 0,
  overflow: 'visible',
  padding: 0,
  pointerEvents: 'none',
})

type Episode = {
  change: PageChange
  /** One promise per page change, through its redirects; the runtime's way to tell them apart. */
  finished: Promise<AbortSignal>
  isOwnWait: boolean
}

/** The submission's button or its form carries the mark of an island that draws its own wait. */
function hasOwnWait(event: NavigationEvent): boolean {
  if (event.submitter?.hasAttribute(OWN_WAIT_ATTRIBUTE) === true) return true
  let form = event.element
  return form instanceof HTMLFormElement && form.querySelector(`[${OWN_WAIT_ATTRIBUTE}]`) !== null
}

function changeOf(event: NavigationEvent): PageChange {
  let isSubmission = event.element instanceof HTMLFormElement
  return {
    form: isSubmission ? event.element : null,
    method: event.method,
    submitter: event.submitter ?? null,
    to: event.to,
  }
}

/** What a click on a link would ask for, or `null` when the runtime leaves it to the browser. */
function linkChangeOf(event: MouseEvent): PageChange | null {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return null
  }
  let link = (event.target as Element | null)?.closest?.('a[href]')
  if (!(link instanceof HTMLAnchorElement)) return null
  if (link.target !== '' || link.hasAttribute('download') || link.origin !== location.origin) {
    return null
  }
  return { form: null, method: 'get', submitter: null, to: link.href }
}

/** What a submitted form would ask for. */
function submitChangeOf(event: SubmitEvent): PageChange | null {
  let form = event.target
  if (!(form instanceof HTMLFormElement)) return null
  let submitter = event.submitter
  let method = (submitter?.getAttribute('formmethod') ?? form.method).toLowerCase()
  if (method === 'post') return { form, method, submitter: submitter ?? null, to: form.action }
  if (method !== 'get') return null
  let url = new URL(submitter?.getAttribute('formaction') ?? form.action, location.href)
  let query = new URLSearchParams()
  for (let [name, value] of new FormData(form, submitter)) {
    if (typeof value === 'string') query.append(name, value)
  }
  url.search = query.toString()
  return { form, method, submitter: submitter ?? null, to: url.href }
}

/**
 * The wait of a page change the browser runtime handles (`32a`–`32d`). From 300 ms after the
 * first click until the new page stands, fails or is stopped, the window line stands at the top
 * and a screen reader hears one sentence; a write with its own mark gets neither. A page change
 * that replaces the waiting one keeps the line with no gap and says nothing again, and a click
 * that only asks again for the same thing is dropped, so the server does not wait twice (`32b`).
 *
 * The runtime reports each page change as `rmx:navigation` with one `finished` for its whole
 * course: it resolves with an aborted signal when the change is stopped or replaced, and rejects
 * when it fails. A replacement is reported, synchronously, before the old `finished` settles, so
 * an episode ends only when the change it is waiting for is still the latest. What a failure
 * says is `PageChangeFailure`'s on a page and `PageChangeFailureCallout`'s in a dialog.
 *
 * Without the runtime (a browser without the Navigation API) nothing is reported, every page
 * change is a document load, and the browser shows its own wait.
 */
export const PageChangeWait = clientEntry(import.meta.url, function PageChangeWait(handle: Handle) {
  let episode: Episode | null = null
  let startedAt = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let isAnnounced = false
  /* The open menu's region the sentence went to, or `null` when it went to this island's own. */
  let menuRegion: Element | null = null
  let layer: HTMLElement | null = null

  function showLine(isShown: boolean): void {
    if (layer === null || typeof layer.togglePopover !== 'function') return
    if (layer.matches(':popover-open') !== isShown) layer.togglePopover(isShown)
  }

  function end(): void {
    clearTimeout(timer)
    episode = null
    showLine(false)
    if (!isAnnounced) return
    isAnnounced = false
    if (menuRegion === null) {
      handle.update()
    } else {
      menuRegion.textContent = ''
      menuRegion = null
    }
  }

  /* The sentence goes to the layer that is not `inert`: the phone's menu while it stands as a modal
     `<dialog>`, this island's region otherwise (`32a`). */
  function announce(): void {
    menuRegion = document.querySelector(`dialog:modal [${PAGE_CHANGE_STATUS_ATTRIBUTE}]`)
    if (menuRegion === null) handle.update()
    else menuRegion.textContent = WAITING_ANNOUNCEMENT
  }

  function wait(): void {
    if (episode === null || episode.isOwnWait) return
    showLine(true)
    if (!isAnnounced) {
      isAnnounced = true
      announce()
    }
  }

  function begin(event: NavigationEvent): void {
    if (event.frameTarget !== undefined) return
    /* A submitter outside its form is reported twice, with the one `finished`. */
    if (episode?.finished === event.finished) return
    let isReplacing = episode !== null
    if (!isReplacing) startedAt = event.timeStamp
    let current: Episode = {
      change: changeOf(event),
      finished: event.finished,
      isOwnWait: hasOwnWait(event),
    }
    episode = current
    clearTimeout(timer)
    if (current.isOwnWait) {
      showLine(false)
    } else {
      timer = setTimeout(wait, delayLeft(startedAt, performance.now()))
    }
    let settle = () => {
      if (episode === current) end()
    }
    current.finished.then(settle, settle)
  }

  function dropRepeat(event: Event, next: PageChange | null): void {
    if (next !== null && episode !== null && isRepeat(episode.change, next)) {
      event.preventDefault()
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('rmx:navigation', begin, { signal: handle.signal })
    /* Captured, before the runtime turns the click into a page change, which would abort the
         waiting one. */
    document.addEventListener('click', (event) => dropRepeat(event, linkChangeOf(event)), {
      capture: true,
      signal: handle.signal,
    })
    document.addEventListener('submit', (event) => dropRepeat(event, submitChangeOf(event)), {
      capture: true,
      signal: handle.signal,
    })
  }

  return () => (
    <>
      <div
        mix={[
          layerStyle,
          ref((node) => {
            layer = node as HTMLElement
          }),
        ]}
        popover="manual"
      >
        <span aria-hidden="true" class="vdm-waitline vdm-waitline--window"></span>
      </div>
      <span class="vdm-sr-only" role="status">
        {isAnnounced && menuRegion === null ? WAITING_ANNOUNCEMENT : null}
      </span>
    </>
  )
})
