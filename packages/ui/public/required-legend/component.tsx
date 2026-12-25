import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { tied } from '../typography.ts'

const legendStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 'var(--line-height-sm)',
  margin: 0,
})

export type RequiredLegendProps = {
  /** The form has one field and no other, so the sentence is said of one. */
  isOneField?: boolean
}

/* The asterisk in the label's colour and weight, as a field's label draws it. */
const starStyle = css({
  color: 'var(--text-primary)',
  fontWeight: 'var(--font-weight-medium)',
})

/**
 * The design system's `.vdm-form__legend`: the sentence before the first field of a form that
 * marks a field with the asterisk (34on3abs). The asterisk is hidden from a screen reader, which
 * would skip it or read it in the wrong case, and the word _hvězdičkou_ stands in for it, so the
 * reader hears the whole sentence (copy thread n25ul4vh).
 */
export function RequiredLegend(handle: Handle<RequiredLegendProps>) {
  return () => (
    <p mix={legendStyle}>
      {handle.props.isOneField ? tied`Pole označené ` : tied`Pole označená `}
      <span aria-hidden="true" mix={starStyle}>
        *
      </span>
      <span class="vdm-sr-only">{tied`hvězdičkou`}</span>
      {handle.props.isOneField ? tied` je povinné.` : tied` jsou povinná.`}
    </p>
  )
}
