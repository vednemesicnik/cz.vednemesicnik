import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { Icon } from '../icon/component.tsx'
import { tied } from '../typography.ts'

const iconStyle = css({ marginLeft: '2px', verticalAlign: '-0.125em' })

/**
 * The design system's `external-link` icon after a link that opens a new tab, and what a screen
 * reader hears of it (tyxr2jqk). It goes last inside the `<a target="_blank">`.
 */
export function NewTabMark(_handle: Handle) {
  return () => (
    <>
      <Icon mix={iconStyle} name="external-link" size="1em" />
      <span class="vdm-sr-only">{tied` (otevře se v nové záložce)`}</span>
    </>
  )
}
