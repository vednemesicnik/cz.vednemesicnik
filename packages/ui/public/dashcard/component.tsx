import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type DashcardProps = {
  /** Its parts, in the design's order: source, count, label, then the bar, the meta and the age. */
  children?: RemixNode
  /** Where the work is done. The whole card is this one link, opened in the same window. */
  href: string
  /** A progress card, which spans two tracks once the grid has two (`11d`). */
  isWide?: boolean
  /**
   * `zero`: the source answered and nothing waits. `unavailable`: the source did not answer and
   * nothing fresh is kept. Both draw the figure in tertiary ink, and the card keeps its link.
   */
  state?: 'unavailable' | 'zero'
}

/* The grid's item: as wide as its track, and a flex box so the card fills the row's height. */
const itemStyle = css({
  display: 'flex',
  minWidth: 0,

  '@container (width >= 332px)': {
    '[data-dashcards] > &[data-wide]': { gridColumn: 'span 2' },
  },
})

/* The design system's `.vdm-dashcard`: a raised card that lifts under the pointer. */
const cardStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--card-border)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-sm)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flex: '1 1 auto',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '2px',
  minWidth: 0,
  overflowWrap: 'anywhere',
  padding: '14px 16px 16px',
  position: 'relative',
  textDecoration: 'none',
  transition:
    'box-shadow var(--transition-base), transform var(--transition-base), border-color var(--transition-base)',

  '&:hover': {
    borderColor: 'var(--border-hover)',
    boxShadow: 'var(--shadow-md)',
    transform: 'translateY(-2px)',
  },
  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
})

/**
 * The design system's `Dashcard` (`11b`): a count from another app with the way to it. Its parts
 * are `DashcardSource`, `DashcardCount` (with `DashcardUnit`), `DashcardLabel`, `DashcardBar`,
 * `DashcardMeta` and `DashcardAge`; each part after the source starts with a comma only a reader
 * hears, so the link is named _Žádosti, 2, Žádosti o účet, nejdéle čeká 4 dny_.
 */
export function Dashcard(handle: Handle<DashcardProps>) {
  return () => {
    let { children, href, isWide = false, state } = handle.props
    return (
      <li data-wide={isWide ? '' : undefined} mix={itemStyle}>
        <a data-dashcard="" data-state={state} href={href} mix={cardStyle}>
          {children}
        </a>
      </li>
    )
  }
}
