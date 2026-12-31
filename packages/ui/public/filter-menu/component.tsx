import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { filterOptionsStyle, filterOptionStyle } from '../filter-option-style.ts'
import { IconCheck } from '../icon-check/component.tsx'
import { IconChevronDown } from '../icon-chevron-down/component.tsx'

export type FilterMenuItem = {
  href: string
  isActive: boolean
  label: string
}

export type FilterMenuProps = {
  /** The answers, of which exactly one holds. */
  items: readonly FilterMenuItem[]
  /** What the list is asked, before the answer on the button: _Rok_. */
  label: string
}

/* The design system's `.vdm-filtermenu`. Never positioned: the panel hangs from the `FilterBar`. */
const menuStyle = css({
  anchorScope: '--filter-menu',
  flex: 'none',
  fontFamily: 'var(--font-family)',
  fontSize: '13px',
  lineHeight: 1.4,
  maxWidth: 'min(240px, 100%)',
})

/* `__trigger`. */
const triggerStyle = css({
  anchorName: '--filter-menu',
  backgroundColor: 'var(--bg-tertiary)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-secondary)',
  cursor: 'pointer',
  display: 'flex',
  listStyle: 'none',
  maxWidth: '100%',
  padding: '3px',
  width: 'fit-content',

  '&::-webkit-details-marker': { display: 'none' },
  '&:hover, [open] > &': { color: 'var(--text-primary)' },
  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
})

/* `__face` of a menu that has an answer (`--set`), as one where an answer always holds has. */
const faceStyle = css({
  alignItems: 'center',
  backgroundColor: 'var(--card-bg)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-sm)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'inline-flex',
  gap: '6px',
  minHeight: '30px',
  minWidth: 0,
  padding: '6px 10px 6px 12px',
  whiteSpace: 'nowrap',

  '& > svg': { color: 'var(--text-tertiary)', flex: 'none' },
  '[open] > * > & > svg': { rotate: '180deg' },
  '@media (pointer: coarse)': { minHeight: '38px' },
})

/* `__name`. */
const nameStyle = css({ flex: 'none' })

/* `__value`: cut where the button would grow over 240 px; the panel has it whole. */
const valueStyle = css({
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 'var(--font-weight-medium)',
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
})

/* `__panel`: under its button, moved left only as far as it has to. A browser that cannot tell one
   menu's button from another's (`anchor-scope`) opens it from the left edge of the bar. */
const panelStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: '10px',
  boxShadow: 'var(--shadow-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: 'var(--font-size-sm)',
  left: 0,
  marginTop: '6px',
  position: 'absolute',
  whiteSpace: 'normal',
  width: 'min(240px, 100%)',
  zIndex: 'var(--z-nav-dropdown)',

  '@supports (anchor-scope: --filter-menu) and (left: anchor(--filter-menu left))': {
    left: 'max(0px, min(anchor(--filter-menu left), 100% - 240px))',
  },
})

/**
 * The design system's `FilterMenu` (Fakturace `10b`): a question about a list behind a button that
 * says its answer, _Rok: 2026_. For answers that grow with the data, and for a second question beside
 * a `StateFilter`. It stands in a `FilterBar`, and draws the shape where exactly one answer holds.
 *
 * A `<details>` with links, so it opens and answers without a script, and `Tab` walks it. With the
 * runtime it opens at the chosen answer, and closes on _Esc_, on a press or a focus elsewhere and once
 * the list shows the answer.
 */
export const FilterMenu = clientEntry(
  import.meta.url,
  function FilterMenu(handle: Handle<FilterMenuProps>) {
    let details: HTMLDetailsElement | null = null
    let trigger: HTMLElement | null = null
    let options: HTMLElement | null = null
    let outside: AbortController | null = null
    let shown = chosenLabel(handle.props.items)
    handle.signal.addEventListener('abort', () => outside?.abort(), { once: true })
    /* Opened by the browser before the island ran. */
    handle.queueTask(() => {
      if (details?.open === true) opened()
    })

    function opened(): void {
      let chosen = options?.querySelector<HTMLElement>('[aria-current="true"]')
      if (options !== null && chosen != null) {
        /* The list alone moves: `scrollIntoView` would move the page too. */
        options.scrollTop = chosen.offsetTop - (options.clientHeight - chosen.offsetHeight) / 2
      }
      outside?.abort()
      outside = new AbortController()
      document.addEventListener(
        'pointerdown',
        (event) => {
          if (details?.contains(event.target as Node) === false) close({ isFocusKept: false })
        },
        { signal: outside.signal },
      )
    }

    function close({ isFocusKept }: { isFocusKept: boolean }): void {
      outside?.abort()
      outside = null
      if (details === null) return
      details.open = false
      if (isFocusKept) trigger?.focus()
    }

    /** Closes it over the answer somebody chose, whose focus would go with the panel. */
    function closeAnswered(): void {
      close({ isFocusKept: details?.contains(document.activeElement) === true })
    }

    return () => {
      let { items, label } = handle.props
      let next = chosenLabel(items)
      if (next !== shown) {
        shown = next
        handle.queueTask(closeAnswered)
      }

      return (
        <details
          data-filter-menu=""
          mix={[
            menuStyle,
            on('toggle', () => {
              if (details?.open === true) opened()
              else close({ isFocusKept: false })
            }),
            on('keydown', (event) => {
              if (event.key !== 'Escape' || details?.open !== true) return
              event.preventDefault()
              close({ isFocusKept: true })
            }),
            on('focusout', (event) => {
              let to = (event as FocusEvent).relatedTarget as Node | null
              if (details?.open === true && to !== null && !details.contains(to)) {
                close({ isFocusKept: false })
              }
            }),
            ref((node) => {
              details = node as HTMLDetailsElement
            }),
          ]}
        >
          <summary
            mix={[
              triggerStyle,
              ref((node) => {
                trigger = node as HTMLElement
              }),
            ]}
          >
            <span mix={faceStyle}>
              <span mix={nameStyle}>{`${label}: `}</span>
              <span mix={valueStyle}>{next}</span>
              <IconChevronDown size={14} />
            </span>
          </summary>
          <div mix={panelStyle}>
            <ul
              aria-label={label}
              mix={[
                filterOptionsStyle,
                ref((node) => {
                  options = node as HTMLElement
                }),
              ]}
              role="list"
            >
              {items.map((item) => (
                <li key={item.href}>
                  <a
                    aria-current={item.isActive ? 'true' : undefined}
                    data-rmx-reset-focus="false"
                    data-rmx-reset-scroll="false"
                    href={item.href}
                    mix={[
                      filterOptionStyle,
                      on('click', () => {
                        if (item.isActive) closeAnswered()
                      }),
                    ]}
                  >
                    {item.isActive ? <IconCheck /> : null}
                    <span>{item.label}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )
    }
  },
)

function chosenLabel(items: readonly FilterMenuItem[]): string {
  return items.find(({ isActive }) => isActive)?.label ?? ''
}
