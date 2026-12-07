import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { buttonAttributes, buttonStyle } from '../button-style.ts'
import { tied } from '../typography.ts'

/**
 * One item of the menu: a link, which opens a new tab unless it stays in the app; a copy of a
 * text to the clipboard, as _Kopírovat odkaz na nahrání děl_; an action sent at once as a `POST`
 * with the page's CSRF token, as _Poslat žádost znovu_; or a line between groups.
 */
export type ActionMenuItem =
  | {
      href: string
      /** An item that stays in the app, like _Vydat nový odkaz…_; the rest open a new tab. */
      isSameTab?: boolean
      label: string
    }
  | { copyText: string; label: string }
  | { action: string; csrfToken: string; label: string }
  | { isSeparator: true }

/** What a screen reader hears after a copy, the design system's word for it. */
const COPIED_LABEL = 'Zkopírováno'

export type ActionMenuProps = {
  /** Names the trigger, which shows only `⋯`: _Další akce VDM_2026_5_. */
  label: string
  items: readonly ActionMenuItem[]
}

/** The gap between `⋯` and the menu, as `.vdm-menu` puts it below its trigger. */
const GAP = 6

/* The design system's `.vdm-actionmenu`; `⋯` takes its look from `buttonStyle`, which reads
   `data-action-menu`. */
const rootStyle = css({ display: 'inline-flex', position: 'relative', verticalAlign: 'middle' })

/* The design system's `.vdm-menu`, its place left to the inline style that puts it below `⋯`. */
const menuStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: '10px',
  boxShadow: 'var(--shadow-lg)',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  maxWidth: '300px',
  minWidth: '200px',
  padding: '6px',
  textAlign: 'left',
  width: 'max-content',
  zIndex: 'var(--z-nav-dropdown)',
})

/* The design system's `.vdm-menu__item`, a link or a button alike. */
const itemStyle = css({
  backgroundColor: 'transparent',
  border: 0,
  borderRadius: 'var(--radius-md)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  cursor: 'pointer',
  display: 'block',
  font: 'inherit',
  padding: '9px 12px',
  textAlign: 'left',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  width: '100%',
  '&:hover, &:focus-visible': { backgroundColor: 'var(--bg-tertiary)', outline: 'none' },
})

/* The design system's `.vdm-menu__sep`. */
const separatorStyle = css({
  backgroundColor: 'var(--border)',
  height: '1px',
  margin: '4px 6px',
})

/**
 * Where the open menu stands, in the trigger's own coordinates: the trigger's right edge, which
 * the menu's right edge meets, and the menu's top. Nothing is measured against the window, whose
 * width and height a page wider than a phone's screen would make wrong.
 */
type Place = { right: number; top: number }

/**
 * The design system's `ActionMenu` on a row (`11a`): `⋯` opens a short list of shortcuts below
 * it. Its items are links, a copy and a form or two, so it is a list that `Tab` walks rather than
 * an arrow-key menu, and it carries no `menu` roles. A click elsewhere, Escape or following an item
 * that stays in the app closes it, Escape returning focus to `⋯`.
 *
 * Drawn as the design system's `.vdm-actionmenu` and `.vdm-menu`, but placed `fixed` from where
 * its trigger is, so a card that rounds its corners with `overflow: hidden` or a table that
 * scrolls sideways cannot cut it off. Not a popover in the top layer: not every browser of the
 * floor in `.browserslistrc` has anchor positioning to tie one to its row. It opens below `⋯`,
 * above it where the window has no room below, and closes when the page scrolls or resizes,
 * which would leave it behind its row.
 */
export const ActionMenu = clientEntry(
  import.meta.url,
  function ActionMenu(handle: Handle<ActionMenuProps>) {
    let isOpen = false
    let isLeaving = false
    let announced = ''
    let root: HTMLElement | null = null
    let trigger: HTMLButtonElement | null = null
    let menu: HTMLElement | null = null
    let place: Place | null = null
    let outside: AbortController | null = null
    let menuId = `action-menu-${handle.id}`
    handle.signal.addEventListener('abort', () => outside?.abort(), { once: true })
    /* The next page is drawn into the same document, so a menu left open would stand over the
       dialog its item led to. It closes once that navigation starts, not in the click: the
       re-render would take the link out before the browser follows it. */
    handle.frame.addEventListener(
      'reloadStart',
      () => {
        if (isOpen && isLeaving) close(false)
      },
      { signal: handle.signal },
    )

    function close(shouldFocusTrigger: boolean): void {
      isOpen = false
      isLeaving = false
      place = null
      outside?.abort()
      outside = null
      handle.update()
      if (shouldFocusTrigger) trigger?.focus()
    }

    function open(): void {
      if (trigger === null) return
      let box = trigger.getBoundingClientRect()
      isOpen = true
      isLeaving = false
      place = { right: box.right, top: box.bottom + GAP }
      outside = new AbortController()
      document.addEventListener(
        'pointerdown',
        (event) => {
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
      handle.update()
      /* Measured once drawn: above `⋯` only where it fits there and not below. The visible part
         of the page is the visual viewport, which a zoomed-out phone makes smaller. */
      handle.queueTask(() => {
        if (menu === null || place === null) return
        let size = menu.getBoundingClientRect().height
        let view = window.visualViewport
        let visibleTop = view?.offsetTop ?? 0
        let visibleBottom = visibleTop + (view?.height ?? window.innerHeight)
        let isShortBelow = box.bottom + GAP + size > visibleBottom
        if (isShortBelow && box.top - GAP - size >= visibleTop) {
          place = { right: place.right, top: box.top - GAP - size }
          handle.update()
        }
      })
    }

    async function copy(text: string): Promise<void> {
      /* Emptied first, so a second copy is announced again. */
      announced = ''
      handle.update()
      try {
        await navigator.clipboard.writeText(text)
        announced = COPIED_LABEL
      } catch {
        announced = ''
      }
      close(true)
    }

    function itemView(item: ActionMenuItem, index: number) {
      if ('isSeparator' in item) return <div key={index} mix={separatorStyle} role="separator" />
      if ('copyText' in item) {
        let text = item.copyText
        return (
          <button key={index} mix={[itemStyle, on('click', () => void copy(text))]} type="button">
            {item.label}
          </button>
        )
      }
      if ('action' in item) {
        return (
          <form action={item.action} key={index} method="post">
            <input name="_csrf" type="hidden" value={item.csrfToken} />
            <button mix={itemStyle} type="submit">
              {item.label}
            </button>
          </form>
        )
      }
      return item.isSameTab === true ? (
        <a
          href={item.href}
          key={index}
          mix={[
            itemStyle,
            on('click', (event) => {
              /* A modified click opens a new tab or window, and this page stays. */
              isLeaving = !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
            }),
          ]}
        >
          {item.label}
        </a>
      ) : (
        <a href={item.href} key={index} mix={itemStyle} rel="noopener" target="_blank">
          {item.label}
          <span class="vdm-sr-only">{tied` (otevře se v nové záložce)`}</span>
        </a>
      )
    }

    return () => {
      let { items, label } = handle.props
      if (items.length === 0) return null

      return (
        <span
          data-action-menu=""
          mix={[
            rootStyle,
            on('keydown', (event) => {
              if (event.key === 'Escape' && isOpen) close(true)
            }),
            on('focusout', (event) => {
              let next = (event as FocusEvent).relatedTarget as Node | null
              if (isOpen && next !== null && root !== null && !root.contains(next)) close(false)
            }),
            ref((node) => {
              root = node as HTMLElement
            }),
          ]}
        >
          <button
            aria-controls={menuId}
            aria-expanded={isOpen ? 'true' : 'false'}
            aria-label={label}
            {...buttonAttributes({ size: 'sm', variant: 'outline' })}
            mix={[
              buttonStyle,
              on('click', () => (isOpen ? close(false) : open())),
              ref((node) => {
                trigger = node as HTMLButtonElement
              }),
            ]}
            type="button"
          >
            ⋯
          </button>
          {isOpen && place !== null ? (
            <div
              id={menuId}
              mix={[
                menuStyle,
                ref((node) => {
                  menu = node as HTMLElement
                }),
              ]}
              style={{
                left: `${place.right}px`,
                position: 'fixed',
                right: 'auto',
                top: `${place.top}px`,
                transform: 'translateX(-100%)',
              }}
            >
              {items.map(itemView)}
            </div>
          ) : null}
          <span class="vdm-sr-only" role="status">
            {announced}
          </span>
        </span>
      )
    }
  },
)
