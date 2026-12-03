import type { Handle, RemixNode } from 'remix/component'

export type PanelItemProps = {
  /** The section's name. */
  children?: RemixNode
  /**
   * How many wait in the section, drawn after its name when above `0`. Given at all, even as
   * `0`, it lays the item out as a row with room for the number, so the name does not move when
   * the number appears; a section that never counts leaves it out.
   */
  count?: number
  href: string
  /** The section the page belongs to. */
  isActive: boolean
}

/* Inline, as `Panel.dc.html` writes them: `css()` would lose to `.vdm-sidebar__item`. */
const ITEM_WITH_COUNT = {
  alignItems: 'center',
  display: 'flex',
  gap: '8px',
  justifyContent: 'space-between',
} as const
const COUNT_STYLE = {
  color: 'var(--state-attention-text)',
  fontSize: '13px',
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 600,
} as const

/** One section in the panel, the active one marked for the eye and for a screen reader. */
export function PanelItem(handle: Handle<PanelItemProps>) {
  return () => {
    let { children, count, href, isActive } = handle.props

    return (
      <a
        aria-current={isActive ? 'page' : undefined}
        class={isActive ? 'vdm-sidebar__item vdm-sidebar__item--active' : 'vdm-sidebar__item'}
        href={href}
        style={count === undefined ? undefined : ITEM_WITH_COUNT}
      >
        {children}
        {count !== undefined && count > 0 ? <span style={COUNT_STYLE}>{String(count)}</span> : null}
      </a>
    )
  }
}
