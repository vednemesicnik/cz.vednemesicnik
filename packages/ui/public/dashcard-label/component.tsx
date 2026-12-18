import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type DashcardLabelProps = { children?: RemixNode }

/* The design system's `.vdm-dashcard__label`, in link ink while the card is under the pointer. */
const labelStyle = css({
  display: 'block',
  fontSize: '15px',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.35,
  textWrap: 'pretty',

  'a[data-dashcard]:hover > &': { color: 'var(--link-strong)' },
})

/* The design system's `.vdm-dashcard__go`: the arrow that says the card leads somewhere. */
const goStyle = css({
  color: 'var(--link-strong)',
  display: 'inline-block',
  marginLeft: '0.25em',
})

/**
 * What a `Dashcard` counts, a fixed noun phrase that never agrees with the number
 * (_Žádosti o účet_), followed by the card's arrow.
 */
export function DashcardLabel(handle: Handle<DashcardLabelProps>) {
  return () => (
    <span mix={labelStyle}>
      {handle.props.children}
      <span aria-hidden="true" mix={goStyle}>
        →
      </span>
      <span class="vdm-sr-only">, </span>
    </span>
  )
}
