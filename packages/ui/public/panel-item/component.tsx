import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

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

/*
 * The design system's `.vdm-sidebar__item`, its `--active` read from `aria-current`, and the
 * menu's 44 px rows (`ds/components.css`). An item that counts is a row with the number at its
 * end, as `Panel.dc.html` draws it.
 */
const itemStyle = css({
  borderRadius: 'var(--radius-lg)',
  color: 'var(--text-secondary)',
  padding: '8px 10px',
  textDecoration: 'none',
  transition: 'background-color var(--transition-fast), color var(--transition-fast)',

  '&:hover': { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-primary)' },
  '&[aria-current="page"], &[aria-current="page"]:hover': {
    backgroundColor: 'var(--primary-light)',
    color: 'var(--link-strong)',
    fontWeight: 'var(--font-weight-semibold)',
  },
  '&[data-count]': {
    alignItems: 'center',
    display: 'flex',
    gap: '8px',
    justifyContent: 'space-between',
  },
  '[data-panel][data-menu] &': {
    alignItems: 'center',
    boxSizing: 'border-box',
    display: 'flex',
    minHeight: '44px',
  },
})

const countStyle = css({
  color: 'var(--state-attention-text)',
  fontSize: '13px',
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 600,
})

/** One section in the panel, the active one marked for the eye and for a screen reader. */
export function PanelItem(handle: Handle<PanelItemProps>) {
  return () => {
    let { children, count, href, isActive } = handle.props

    return (
      <a
        aria-current={isActive ? 'page' : undefined}
        data-count={count === undefined ? undefined : String(count)}
        href={href}
        mix={itemStyle}
      >
        {children}
        {count !== undefined && count > 0 ? <span mix={countStyle}>{String(count)}</span> : null}
      </a>
    )
  }
}
