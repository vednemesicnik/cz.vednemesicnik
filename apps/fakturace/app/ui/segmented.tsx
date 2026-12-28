import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/**
 * The design's segmented control — up to four short choices, the chosen one a
 * white card with a shadow rather than a colour fill. Colour stays with actions.
 *
 * ## Why links and not radios
 *
 * The design draws this as a radio group, and as a radio group it needs JavaScript
 * to do anything: a radio does not submit its form when you pick it. The overview
 * filter is a view of a list at a URL, so links say the same thing and mean it —
 * bookmarkable, shareable, back-button-correct, and working with scripting off.
 * Each option carries the rest of the query with it, so switching the filter does
 * not silently drop the year or what was typed into search.
 *
 * `aria-current` is what tells assistive tech which one is on; the white fill is
 * only the visible half of that.
 */

const groupStyle = css({
  background: 'var(--color-surface)',
  border: '1px solid var(--color-line-control)',
  borderRadius: '10px',
  display: 'inline-flex',
  gap: '2px',
  padding: '3px',
})

const optionStyle = css({
  borderRadius: '7px',
  color: 'var(--color-neutral-700)',
  display: 'inline-flex',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-xs)',
  padding: '5px 11px',
  textDecoration: 'none',
  whiteSpace: 'nowrap',

  '&:hover': {
    background: 'var(--color-hover-quiet)',
    color: 'var(--color-text)',
  },

  '&[aria-current="true"]': {
    background: 'var(--color-surface-raised)',
    boxShadow: 'var(--shadow-sm)',
    color: 'var(--color-text)',
  },

  '&[aria-current="true"]:hover': {
    background: 'var(--color-surface-raised)',
  },
})

export type SegmentedOption = {
  current: boolean
  href: string
  label: string
}

export type SegmentedProps = {
  /** Names the group for assistive tech — there is no visible label. */
  label: string
  options: SegmentedOption[]
}

export function Segmented(handle: Handle<SegmentedProps>) {
  return () => {
    let { label, options } = handle.props

    return (
      <div aria-label={label} mix={groupStyle} role="group">
        {options.map((option) => (
          <a
            aria-current={option.current ? 'true' : undefined}
            href={option.href}
            key={option.label}
            mix={optionStyle}
          >
            {option.label}
          </a>
        ))}
      </div>
    )
  }
}
