import { css } from 'remix/component'

import { Icon } from '../icon/component.tsx'

/* A box one line high, so the icon stays on the message's first line (mndtjoni). */
const iconStyle = css({ color: 'var(--toast-error)', flex: 'none', height: '1lh', width: '16px' })

/** The alert icon an error `Toast` starts with, as the design system draws it. */
export function ToastErrorIcon() {
  return () => <Icon mix={iconStyle} name="circle-alert" />
}
