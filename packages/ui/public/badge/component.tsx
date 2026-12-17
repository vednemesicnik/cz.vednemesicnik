import type { Handle, Props, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/**
 * The design system's badge colours, each with its own fill and ink, and `outline`, a hairline
 * with no fill, for a property of a thing rather than a state its work changes (_Sdílený_).
 */
export type BadgeTone = 'amber' | 'azure' | 'emerald' | 'outline' | 'rose' | 'violet'

export type BadgeProps = Omit<Props<'span'>, 'children' | 'class'> & {
  children?: RemixNode
  tone: BadgeTone
}

/* The design system's `.vdm-badge` and its tones (`ds/components/bundle.css`). */
const badgeStyle = css({
  alignItems: 'center',
  boxSizing: 'border-box',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 'var(--font-weight-semibold)',
  /* One line is 1em + 12px tall and fully round; a long label wraps onto lines 1.3 apart inside
     a box with the same corner, and a word longer than the line breaks. */
  lineHeight: 1.3,
  maxWidth: '100%',
  overflowWrap: 'break-word',
  padding: 'calc(6px - 0.15em) 14px',
  borderRadius: 'calc(0.5em + 6px)',

  '&[data-tone="amber"]': {
    backgroundColor: 'var(--badge-amber-bg)',
    color: 'var(--badge-amber-text)',
  },
  '&[data-tone="azure"]': {
    backgroundColor: 'var(--badge-azure-bg)',
    color: 'var(--badge-azure-text)',
  },
  '&[data-tone="emerald"]': {
    backgroundColor: 'var(--badge-emerald-bg)',
    color: 'var(--badge-emerald-text)',
  },
  '&[data-tone="outline"]': {
    backgroundColor: 'transparent',
    boxShadow: 'inset 0 0 0 1px var(--badge-outline-border)',
    color: 'var(--text-secondary)',
  },
  '&[data-tone="rose"]': {
    backgroundColor: 'var(--badge-rose-bg)',
    color: 'var(--badge-rose-text)',
  },
  '&[data-tone="violet"]': {
    backgroundColor: 'var(--badge-violet-bg)',
    color: 'var(--badge-violet-text)',
  },
})

/**
 * The design system's badge: a short label in a coloured pill, such as the issue a link uploads
 * to or _Správce_ beside an account. Its other attributes reach the `<span>` as they are, and a
 * `mix` places it.
 */
export function Badge(handle: Handle<BadgeProps>) {
  return () => {
    let { children, mix, tone, ...attributes } = handle.props

    return (
      <span {...attributes} data-tone={tone} mix={[badgeStyle, mix]}>
        {children}
      </span>
    )
  }
}
