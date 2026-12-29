import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { ActionMenuCopyFace } from '../action-menu-copy-face/component.tsx'
import { buttonAttributes, buttonStyle } from '../button-style.ts'
import { CopyByHandDialog } from '../copy-by-hand-dialog/component.tsx'
import { COPIED_LABEL, COPIED_MS } from '../copying.ts'
import { tied } from '../typography.ts'

/** An item that removes or takes something away, drawn in the design system's danger colour. */
export type ActionMenuItemTone = 'danger'

/**
 * One item of the menu: a link, which opens a new tab unless it stays in the app; a copy of a
 * text to the clipboard, as _Kopírovat odkaz na nahrání děl_; an action sent at once as a `POST`
 * with the page's CSRF token, as _Poslat žádost znovu_; or a line between groups.
 */
export type ActionMenuItem =
  | {
      href: string
      /**
       * Loads the next page whole rather than within this one (`data-rmx-document`), in the same
       * tab, as _Odebrat…_ in Nastavení, whose question focuses its button only on a load.
       */
      isDocument?: boolean
      /** An item that stays in the app, like _Vydat nový odkaz…_; the rest open a new tab. */
      isSameTab?: boolean
      label: string
      tone?: ActionMenuItemTone
    }
  | { copyText: string; label: string }
  | {
      action: string
      csrfToken: string
      /** Sent beside the token as hidden fields, as `isAdmin` beside _Nastavit jako správce_. */
      fields?: Readonly<Record<string, string>>
      /**
       * Leaves the window where it is over the page change (`data-rmx-reset-scroll`), for an action
       * sent on one row after another, such as _Označit jako mimo redakci_.
       */
      keepsScroll?: boolean
      label: string
      tone?: ActionMenuItemTone
    }
  | { isSeparator: true }

export type ActionMenuProps = {
  /** Names the trigger, which shows only `⋯`: _Další akce VDM_2026_5_. */
  label: string
  items: readonly ActionMenuItem[]
  /**
   * Where the menu stands: `end` on the right edge of `⋯`, for one at the end of a list's row;
   * `group` on the left edge of the `ActionMenuGroup` around it, and at least as wide. In a
   * `DetailHeader` whose actions stand at the end of the title's row, it holds the group's right
   * edge.
   */
  opensFrom?: 'end' | 'group'
  /** `sm` in a row of a list, `md` beside a page's buttons. */
  size?: 'md' | 'sm'
}

/** The gap between `⋯` and the menu, as `.vdm-menu` puts it below its trigger. */
const GAP = 6

/* The design system's `.vdm-actionmenu`, but for its `position`, which the `<details>` inside
   takes; `⋯` takes its look from `buttonStyle`, which reads the `<details>`' `data-action-menu`. */
const rootStyle = css({ display: 'inline-flex', verticalAlign: 'middle' })

/* The box the menu stands below until the island places it. The status beside it stays outside,
   since a closed `<details>` hides what it holds and a copy closes it. */
const detailsStyle = css({
  position: 'relative',
  /* The group is the box instead. */
  '&[data-from="group"]': { position: 'static' },
})

/* The design system's `.vdm-menu`: below `⋯`, its right edge on `⋯`'s (`.vdm-menu--end`) or its
   left edge on the group's (`.vdm-actionmenu__group .vdm-menu--start`), until the island places it
   `fixed` with an inline style. */
const menuStyle = css({
  position: 'absolute',
  right: 0,
  top: `calc(100% + ${GAP}px)`,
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
  '&[data-from="group"]': { left: 0, minWidth: '100%', right: 'auto' },
  /* The island reads `--vdm-menu-edge`, so that the width where the menu changes its edge is here
     alone. */
  '@container detail-header (width >= 732px)': {
    '[data-detail-header-actions] &[data-from="group"]': {
      '--vdm-menu-edge': 'end',
      left: 'auto',
      right: 0,
    },
  },
})

/* The design system's `.vdm-menu__item`, a link or a button alike. The surface is the mouse's and the
   ring the keyboard's, so an item under a resting pointer never looks like the one in focus, which
   lies over the neighbours it touches (`34b`). */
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
  '&:hover': { backgroundColor: 'var(--bg-tertiary)' },
  '&:focus-visible': {
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
    position: 'relative',
    zIndex: 1,
  },
  '&[data-tone="danger"]': { color: 'var(--error-text)' },
  '&[data-tone="danger"]:focus-visible': { boxShadow: 'var(--focus-shadow-danger)' },
})

/* The design system's `.vdm-menu__sep`. */
const separatorStyle = css({
  backgroundColor: 'var(--border)',
  height: '1px',
  margin: '4px 6px',
})

/**
 * Where the open menu stands, in the coordinates of its anchor, `⋯` or the group around it: the
 * menu's top, the anchor's edge the menu meets (the one `opensFrom` names, or the other where the
 * menu would run past the screen by more from the first) and the group's width. Nothing is
 * measured against the window, whose width and height a page wider than a phone's screen would
 * make wrong. `offset` is how far from there a browser draws a `fixed` box inside a size container
 * that it makes the box's containing block, as `DetailHeader` is; elsewhere it is 0.
 */
type Place = {
  edge: number
  isFromStart: boolean
  minWidth: number | null
  offset: { left: number; top: number }
  top: number
}

/**
 * The design system's `ActionMenu` on a row (`11a`): `⋯` opens a short list of shortcuts below
 * it. Its items are links, a copy and a form or two, so it is a list that `Tab` walks rather than
 * an arrow-key menu, and it carries no `menu` roles. A click elsewhere, Escape, following an item
 * that stays in the app or an action that went through closes it, Escape returning focus to `⋯`.
 *
 * `⋯` is the `<summary>` of a `<details>`, which the browser opens by itself before and without
 * the runtime, the menu standing below `⋯` as the design system's `.vdm-menu` does; a copy needs
 * the runtime. After a copy the item says _Zkopírováno_ in its own place for 2 s and the menu
 * closes with the focus back on `⋯`; a clipboard that refused closes it and opens a
 * `CopyByHandDialog`. Once the island runs, it opens and closes the `<details>` itself and places the
 * menu `fixed` from where `⋯` is, so a card that rounds its corners with `overflow: hidden` or a
 * table that scrolls sideways cannot cut it off. Not a popover in the top layer: not every browser of the
 * floor in `.browserslistrc` has anchor positioning to tie one to its row. It opens below `⋯`,
 * above it where the window has no room below, and from the edge that `opensFrom` names,
 * from the other where that cuts less of it off. It closes when the page scrolls or resizes,
 * which would leave it behind its row.
 */
export const ActionMenu = clientEntry(
  import.meta.url,
  function ActionMenu(handle: Handle<ActionMenuProps>) {
    let isOpen = false
    let isLeaving = false
    let announced = ''
    /* The item that says it was copied, by its place, until the menu closes. */
    let copiedIndex: number | null = null
    let copiedTimer: ReturnType<typeof setTimeout> | undefined
    /* What the clipboard refused, while the dialog with it stands. */
    let refused: { label: string; text: string } | null = null
    let root: HTMLElement | null = null
    let trigger: HTMLElement | null = null
    let menu: HTMLElement | null = null
    let details: HTMLDetailsElement | null = null
    let place: Place | null = null
    let outside: AbortController | null = null
    handle.signal.addEventListener(
      'abort',
      () => {
        clearTimeout(copiedTimer)
        outside?.abort()
      },
      { once: true },
    )
    /* Opened by the browser before the island ran: it takes the open menu over, placed. */
    handle.queueTask(() => {
      if (details?.open === true && !isOpen) open()
    })
    /* The next page is drawn into the same document, so a menu left open would stand over the
       dialog its item led to, or offer the actions of whoever took the row's place. A link closes
       it once that navigation starts, not in the click: the re-render would take the link out
       before the browser follows it. An action closes it once the next page stands: one that
       failed leaves the menu open, with the focus on its button. */
    if (typeof window !== 'undefined') {
      handle.frame.addEventListener(
        'reloadStart',
        (event) => {
          if (!isOpen) return
          if (isLeaving) return close(false)
          if (!(event.element instanceof HTMLFormElement) || !root?.contains(event.element)) return
          event.finished.then(
            (stopped) => {
              if (!stopped.aborted && !handle.signal.aborted && isOpen) close(false)
            },
            () => {},
          )
        },
        { signal: handle.signal },
      )
    }

    function close(shouldFocusTrigger: boolean): void {
      isOpen = false
      isLeaving = false
      place = null
      clearTimeout(copiedTimer)
      copiedIndex = null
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
      let group = handle.props.opensFrom === 'group' ? root?.parentElement : null
      let startsFirst =
        group != null &&
        menu !== null &&
        getComputedStyle(menu).getPropertyValue('--vdm-menu-edge').trim() !== 'end'
      let anchor = group?.getBoundingClientRect() ?? box
      place = {
        edge: startsFirst ? anchor.left : anchor.right,
        isFromStart: startsFirst,
        minWidth: group == null ? null : anchor.width,
        offset: { left: 0, top: 0 },
        top: box.bottom + GAP,
      }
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
      /* Measured once drawn: above `⋯` only where it fits there and not below, and from the
         anchor's other edge only where it runs past the screen by more than it would from there, as from a
         `⋯` near the start of a narrow column. The visible part of the
         page is the visual viewport, which a zoomed-out phone makes smaller. */
      handle.queueTask(() => {
        if (menu === null || place === null) return
        let { height, left: drawnLeft, top: drawnTop, width } = menu.getBoundingClientRect()
        let offset = {
          left: drawnLeft - (place.isFromStart ? place.edge : place.edge - width),
          top: drawnTop - place.top,
        }
        let view = window.visualViewport
        let visibleLeft = view?.offsetLeft ?? 0
        let visibleRight = visibleLeft + (view?.width ?? window.innerWidth)
        let visibleTop = view?.offsetTop ?? 0
        let visibleBottom = visibleTop + (view?.height ?? window.innerHeight)
        let isShortBelow = box.bottom + GAP + height > visibleBottom
        let top =
          isShortBelow && box.top - GAP - height >= visibleTop ? box.top - GAP - height : place.top
        let overLeft = visibleLeft - (anchor.right - width)
        let overRight = anchor.left + width - visibleRight
        let isFromStart = startsFirst
          ? !(overRight > 0 && overLeft < overRight)
          : overLeft > 0 && overRight < overLeft
        /* Less than half a pixel is rounding. */
        let isOffset = Math.hypot(offset.left, offset.top) > 0.5
        if (isOffset || top !== place.top || isFromStart !== place.isFromStart) {
          place = {
            ...place,
            edge: isFromStart ? anchor.left : anchor.right,
            isFromStart,
            offset,
            top,
          }
          handle.update()
        }
      })
    }

    async function copy(item: { copyText: string; label: string }, index: number): Promise<void> {
      /* Emptied first, so a second copy is announced again. */
      announced = ''
      clearTimeout(copiedTimer)
      copiedIndex = null
      handle.update()
      try {
        await navigator.clipboard.writeText(item.copyText)
      } catch {
        if (handle.signal.aborted) return
        refused = { label: item.label, text: item.copyText }
        return close(false)
      }
      if (handle.signal.aborted) return
      announced = COPIED_LABEL
      /* Closed meanwhile, by Esc or a click elsewhere: only the announcement is left to make. */
      if (isOpen) {
        copiedIndex = index
        clearTimeout(copiedTimer)
        copiedTimer = setTimeout(() => close(true), COPIED_MS)
      }
      handle.update()
    }

    function itemView(item: ActionMenuItem, index: number) {
      if ('isSeparator' in item) return <div key={index} mix={separatorStyle} role="separator" />
      if ('copyText' in item) {
        return (
          <button
            key={index}
            mix={[itemStyle, on('click', () => void copy(item, index))]}
            type="button"
          >
            <ActionMenuCopyFace isCopied={copiedIndex === index} label={item.label} />
          </button>
        )
      }
      if ('action' in item) {
        return (
          <form
            action={item.action}
            data-rmx-reset-scroll={item.keepsScroll === true ? 'false' : undefined}
            key={index}
            method="post"
          >
            <input name="_csrf" type="hidden" value={item.csrfToken} />
            {Object.entries(item.fields ?? {}).map(([name, value]) => (
              <input key={name} name={name} type="hidden" value={value} />
            ))}
            <button data-tone={item.tone} mix={itemStyle} type="submit">
              {item.label}
            </button>
          </form>
        )
      }
      return item.isSameTab === true || item.isDocument === true ? (
        <a
          data-rmx-document={item.isDocument === true ? '' : undefined}
          data-tone={item.tone}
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
        <a
          data-tone={item.tone}
          href={item.href}
          key={index}
          mix={itemStyle}
          rel="noopener"
          target="_blank"
        >
          {item.label}
          <span class="vdm-sr-only">{tied` (otevře se v nové záložce)`}</span>
        </a>
      )
    }

    return () => {
      let { items, label, opensFrom = 'end', size = 'sm' } = handle.props
      /* The dialog outlasts a reload in the background, but not the item it is about, which goes
         when the island is kept for another page. */
      if (!items.some((item) => 'copyText' in item && item.copyText === refused?.text)) {
        refused = null
      }
      if (items.length === 0) return null

      return (
        <span
          mix={[
            rootStyle,
            on('keydown', (event) => {
              if (event.key !== 'Escape' || !isOpen) return
              /* Taken, so a dialog around the menu stays open. */
              event.preventDefault()
              close(true)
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
          <details
            data-action-menu=""
            data-from={opensFrom === 'group' ? 'group' : undefined}
            mix={[
              detailsStyle,
              /* Opened by the browser while the island had it closed, by a search of the page
                 that found an item: the island takes it over, placed. */
              on('toggle', (event) => {
                if ((event.currentTarget as HTMLDetailsElement).open && !isOpen) open()
              }),
              ref((node) => {
                details = node as HTMLDetailsElement
              }),
            ]}
            /* Never `false`: hydrating would shut a `<details>` the browser opened before. */
            open={isOpen || undefined}
          >
            <summary
              aria-label={label}
              {...buttonAttributes({ size, variant: 'outline' })}
              mix={[
                buttonStyle,
                on('click', (event) => {
                  /* The island opens and closes it, so the browser's own toggle is not wanted. */
                  event.preventDefault()
                  if (isOpen) close(false)
                  else open()
                }),
                ref((node) => {
                  trigger = node as HTMLElement
                }),
              ]}
            >
              ⋯
            </summary>
            <div
              data-from={opensFrom === 'group' ? 'group' : undefined}
              mix={[
                menuStyle,
                ref((node) => {
                  menu = node as HTMLElement
                }),
              ]}
              style={
                place === null
                  ? undefined
                  : {
                      left: `${place.edge - place.offset.left}px`,
                      minWidth: place.minWidth === null ? undefined : `${place.minWidth}px`,
                      position: 'fixed',
                      right: 'auto',
                      top: `${place.top - place.offset.top}px`,
                      transform: place.isFromStart ? 'none' : 'translateX(-100%)',
                    }
              }
            >
              {items.map(itemView)}
            </div>
          </details>
          <span class="vdm-sr-only" role="status">
            {announced}
          </span>
          {refused === null ? null : (
            <CopyByHandDialog
              onClose={() => {
                refused = null
                handle.update()
                trigger?.focus()
              }}
              title={refused.label}
              value={refused.text}
            />
          )}
        </span>
      )
    }
  },
)
