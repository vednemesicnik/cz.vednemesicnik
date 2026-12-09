import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-access__you`: lighter than the name it follows. */
const youStyle = css({
  color: 'var(--text-secondary)',
  fontWeight: 'var(--font-weight-regular)',
})

/** _(vy)_ after the `AccessName` of the signed-in person's own row. */
export function AccessYou(_handle: Handle) {
  return () => (
    <>
      {' '}
      <span mix={youStyle}>(vy)</span>
    </>
  )
}
