import { css } from 'remix/component'

/** A note over the form that takes focus when the page comes back with it, without a ring: the
    tint says it, and nothing in it can be pressed. */
export const messageStyle = css({ '&:focus': { outline: 'none' } })
