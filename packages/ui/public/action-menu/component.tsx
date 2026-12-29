import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'
import { PANEL_GAP, createAnchoredPanel } from '../anchored-panel.ts'
import { buttonAttributes, buttonStyle } from '../button-style.ts'
import { popoverAnchor } from '../popover-anchor.ts'
import { tied } from '../typography.ts'

/** An item that removes or takes something away, drawn in the design system's danger colour. */
export type ActionMenuItemTone = 'danger'

/**
 * One item of the menu: a link, which opens a new tab unless it stays in the app; a copy of a
 * text to the clipboard, as _Kopírovat odkaz na nahrání děl_; a small panel opened under `⋯`; an
 * action sent at once as a `POST` with the page's CSRF token, as _Poslat žádost znovu_; or a line
 * between groups.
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
  /** Opens the `Popover` of that `id` under `⋯`, as _Upravit interní poznámku_. */
  | { label: string; popoverId: string }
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

/** What a screen reader hears after a copy, the design system's word for it. */
const COPIED_LABEL = 'Zkopírováno'

export type ActionMenuProps = {
  /** Names the trigger, which shows only `⋯`: _Další akce VDM_2026_5_. */
  label: string
  items: readonly ActionMenuItem[]
  /**
   * Where the menu stands: `end` on the right edge of `⋯`, for one at the end of a list's row;
   * `group` on the left edge of the `ActionMenuGroup` around it, and at least as wide.
   */
  opensFrom?: 'end' | 'group'
  /** `sm` in a row of a list, `md` beside a page's buttons. */
  size?: 'md' | 'sm'
}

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
  top: `calc(100% + ${PANEL_GAP}px)`,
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
 * The design system's `ActionMenu` on a row (`11a`): `⋯` opens a short list of shortcuts below
 * it. Its items are links, a copy, a panel to open and a form or two, so it is a list that `Tab` walks rather than
 * an arrow-key menu, and it carries no `menu` roles. A click elsewhere, Escape, following an item
 * that stays in the app or an action that went through closes it, Escape returning focus to `⋯`.
 *
 * `⋯` is the `<summary>` of a `<details>`, which the browser opens by itself before and without
 * the runtime, the menu standing below `⋯` as the design system's `.vdm-menu` does; a copy needs
 * the runtime. Once the island runs, `createAnchoredPanel` places the menu, from the edge that
 * `opensFrom` names, and closes it.
 */
export const ActionMenu = clientEntry(
  import.meta.url,
  function ActionMenu(handle: Handle<ActionMenuProps>) {
    let isLeaving = false
    let announced = ''
    let root: HTMLElement | null = null
    let trigger: HTMLElement | null = null
    let menu: HTMLElement | null = null
    let details: HTMLDetailsElement | null = null
    let isFromGroup = () => handle.props.opensFrom === 'group'
    let forgetLeaving = () => {
      isLeaving = false
    }
    let panel = createAnchoredPanel(handle, {
      anchor: () => (isFromGroup() ? (root?.parentElement ?? null) : trigger),
      details: () => details,
      isFromStart: isFromGroup,
      onClose: forgetLeaving,
      onOpen: forgetLeaving,
      panel: () => menu,
      root: () => root,
      trigger: () => trigger,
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
          if (!panel.isOpen()) return
          if (isLeaving) return panel.close(false)
          if (!(event.element instanceof HTMLFormElement) || !root?.contains(event.element)) return
          event.finished.then(
            (stopped) => {
              if (!stopped.aborted && !handle.signal.aborted && panel.isOpen()) panel.close(false)
            },
            () => {},
          )
        },
        { signal: handle.signal },
      )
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
      panel.close(true)
    }

    /* The menu closes and the panel stands under `⋯`, which had the item and gets the focus back
       when the panel closes: the browser returns it to what had it before. */
    function openPopover(event: Event, popoverId: string): void {
      let popover = document.getElementById(popoverId)
      if (popover === null || trigger === null) return
      event.preventDefault()
      panel.close(true)
      popover.style.setProperty('position-anchor', popoverAnchor(handle.id))
      /* The source puts the panel after `⋯` for `Tab`; an older browser ignores it. */
      popover.showPopover({ source: trigger })
      popover.addEventListener(
        'beforetoggle',
        () => popover.style.removeProperty('position-anchor'),
        { once: true },
      )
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
      if ('popoverId' in item) {
        let { label, popoverId } = item
        return (
          <button
            key={index}
            mix={[itemStyle, on('click', (event) => openPopover(event, popoverId))]}
            popovertarget={popoverId}
            type="button"
          >
            {label}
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
      if (items.length === 0) return null
      /* By the panels' own names a browser hangs them here with no script too, and by the menu's
         own the script tells it from a trigger that a panel has besides. */
      let popoverIds = items.flatMap((item) => ('popoverId' in item ? [item.popoverId] : []))
      let anchorName = [handle.id, ...popoverIds].map(popoverAnchor).join(', ')

      return (
        <span
          mix={[
            rootStyle,
            on('keydown', (event) => panel.onKeydown(event)),
            on('focusout', (event) => panel.onFocusout(event)),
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
              on('toggle', (event) => panel.onToggle(event)),
              ref((node) => {
                details = node as HTMLDetailsElement
              }),
            ]}
            /* Never `false`: hydrating would shut a `<details>` the browser opened before. */
            open={panel.isOpen() || undefined}
          >
            <summary
              aria-label={label}
              {...buttonAttributes({ size, variant: 'outline' })}
              mix={[
                buttonStyle,
                on('click', (event) => panel.onTriggerClick(event)),
                ref((node) => {
                  trigger = node as HTMLElement
                }),
              ]}
              style={popoverIds.length === 0 ? undefined : { anchorName }}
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
              style={panel.style()}
            >
              {items.map(itemView)}
            </div>
          </details>
          <span class="vdm-sr-only" role="status">
            {announced}
          </span>
        </span>
      )
    }
  },
)
