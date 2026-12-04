import type { Handle } from 'remix/component'

import { tied } from '../typography.ts'

/**
 * The design system's `.vdm-form__legend`: the sentence before the first field of a form that
 * marks a field with the asterisk (34on3abs). The asterisk is hidden from a screen reader, which
 * would skip it or read it in the wrong case, and the word _hvězdičkou_ stands in for it, so the
 * reader hears the whole sentence (copy thread n25ul4vh).
 */
export function RequiredLegend(_handle: Handle) {
  return () => (
    <p class="vdm-form__legend">
      {tied`Pole označená `}
      <span aria-hidden="true" class="vdm-field__required">
        *
      </span>
      <span class="vdm-sr-only">{tied`hvězdičkou`}</span>
      {tied` jsou povinná.`}
    </p>
  )
}
