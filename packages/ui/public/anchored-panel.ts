import type { Handle } from 'remix/component'

/** The gap between the trigger and its panel, as `.vdm-menu` puts it below its trigger. */
export const PANEL_GAP = 6

/**
 * Where the open panel stands, in the coordinates of its anchor: its top, the anchor's edge it
 * meets (the one it opens from, or the other where the panel would run past the screen by more
 * from the first) and, for a panel at least as wide as its anchor, that width. Nothing is measured
 * against the window, whose width and height a page wider than a phone's screen would make wrong.
 */
type Place = { edge: number; isFromStart: boolean; minWidth: number | null; top: number }

/** What an island hands over: its elements, once drawn, and which edge the panel opens from. */
export type AnchoredPanelParts = {
  /** What the panel lines up with, where it is not the trigger. */
  anchor?: () => HTMLElement | null
  /** The `<details>` whose `<summary>` is the trigger. */
  details: () => HTMLDetailsElement | null
  /** Opens from the anchor's start edge and is at least as wide; from its end edge otherwise. */
  isFromStart?: () => boolean
  onClose?: () => void
  onOpen?: () => void
  panel: () => HTMLElement | null
  /** A press or a focus outside of it closes the panel. */
  root: () => HTMLElement | null
  trigger: () => HTMLElement | null
}

/**
 * The panel an island hangs under a `<summary>`, such as the menu of `ActionMenu`. The browser
 * opens the `<details>` by itself before and without the runtime, the panel standing where the
 * component's own style puts it. Once the island runs, it opens and closes the `<details>` itself
 * and places the panel `fixed` from where the trigger is, so a card that rounds its corners with
 * `overflow: hidden` or a table that scrolls sideways cannot cut it off. Not a popover in the top
 * layer: not every browser of the floor in `.browserslistrc` has anchor positioning to tie one to
 * its trigger.
 *
 * It opens below the trigger, above it where the window has no room below, and from the edge
 * `isFromStart` names, from the other where that cuts less of it off. A press or a focus elsewhere
 * closes it, Escape closes it and returns the focus to the trigger, and so does a scroll or a
 * resize of the page, which would leave it behind.
 *
 * @param handle The island's own handle, updated with every change.
 * @returns What the island draws from (`isOpen`, `style`), what it calls (`close`) and the
 * listeners of its elements: `onKeydown` and `onFocusout` on the root, `onToggle` on the
 * `<details>`, `onTriggerClick` on the `<summary>`.
 */
export function createAnchoredPanel(
  handle: Pick<Handle, 'queueTask' | 'signal' | 'update'>,
  parts: AnchoredPanelParts,
) {
  let isOpen = false
  let place: Place | null = null
  let outside: AbortController | null = null
  handle.signal.addEventListener('abort', () => outside?.abort(), { once: true })
  /* Opened by the browser before the island ran: it takes the open panel over, placed. */
  handle.queueTask(() => {
    if (parts.details()?.open === true && !isOpen) open()
  })

  function close(shouldFocusTrigger: boolean): void {
    isOpen = false
    place = null
    outside?.abort()
    outside = null
    parts.onClose?.()
    void handle.update()
    if (shouldFocusTrigger) parts.trigger()?.focus()
  }

  function open(): void {
    let trigger = parts.trigger()
    if (trigger === null) return
    let box = trigger.getBoundingClientRect()
    isOpen = true
    let startsFirst = parts.isFromStart?.() === true
    let anchor = parts.anchor?.()?.getBoundingClientRect() ?? box
    place = {
      edge: startsFirst ? anchor.left : anchor.right,
      isFromStart: startsFirst,
      minWidth: startsFirst ? anchor.width : null,
      top: box.bottom + PANEL_GAP,
    }
    outside = new AbortController()
    document.addEventListener(
      'pointerdown',
      (event) => {
        let root = parts.root()
        if (root !== null && !root.contains(event.target as Node)) close(false)
      },
      { signal: outside.signal },
    )
    /* Captured, so a table that scrolls sideways closes it too. */
    window.addEventListener('scroll', () => close(false), {
      capture: true,
      signal: outside.signal,
    })
    window.addEventListener('resize', () => close(false), { signal: outside.signal })
    parts.onOpen?.()
    void handle.update()
    /* Measured once drawn: above the trigger only where it fits there and not below, and from the
       anchor's other edge only where it runs past the screen by more than it would from there, as
       from a trigger near the start of a narrow column. The visible part of the page is the visual
       viewport, which a zoomed-out phone makes smaller. */
    handle.queueTask(() => {
      let panel = parts.panel()
      if (panel === null || place === null) return
      let { height, width } = panel.getBoundingClientRect()
      let view = window.visualViewport
      let visibleLeft = view?.offsetLeft ?? 0
      let visibleRight = visibleLeft + (view?.width ?? window.innerWidth)
      let visibleTop = view?.offsetTop ?? 0
      let visibleBottom = visibleTop + (view?.height ?? window.innerHeight)
      let above = box.top - PANEL_GAP - height
      let isShortBelow = box.bottom + PANEL_GAP + height > visibleBottom
      let top = isShortBelow && above >= visibleTop ? above : place.top
      let overLeft = visibleLeft - (anchor.right - width)
      let overRight = anchor.left + width - visibleRight
      let isFromStart = startsFirst
        ? !(overRight > 0 && overLeft < overRight)
        : overLeft > 0 && overRight < overLeft
      if (top !== place.top || isFromStart !== place.isFromStart) {
        place = { ...place, edge: isFromStart ? anchor.left : anchor.right, isFromStart, top }
        void handle.update()
      }
    })
  }

  return {
    close,
    isOpen: () => isOpen,

    onFocusout(event: Event): void {
      let next = (event as FocusEvent).relatedTarget as Node | null
      let root = parts.root()
      if (isOpen && next !== null && root !== null && !root.contains(next)) close(false)
    },

    onKeydown(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || !isOpen) return
      /* Taken, so a dialog around the panel stays open. */
      event.preventDefault()
      close(true)
    },

    /* Opened by the browser while the island had it closed, by a search of the page that found
       something in the panel: the island takes it over, placed. */
    onToggle(event: Event): void {
      if ((event.currentTarget as HTMLDetailsElement).open && !isOpen) open()
    },

    /* The island opens and closes it, so the browser's own toggle is not wanted. */
    onTriggerClick(event: Event): void {
      event.preventDefault()
      if (isOpen) close(false)
      else open()
    },

    /** The panel's inline style; nothing until it is placed. */
    style() {
      if (place === null) return undefined
      return {
        left: `${place.edge}px`,
        minWidth: place.minWidth === null ? undefined : `${place.minWidth}px`,
        position: 'fixed' as const,
        right: 'auto',
        top: `${place.top}px`,
        transform: place.isFromStart ? 'none' : 'translateX(-100%)',
      }
    },
  }
}
