/** As the design system's `Button`: `primary` for the one action of a page, `ghost` for the way back. */
export type ButtonEmphasis = 'danger' | 'ghost' | 'outline' | 'primary' | 'secondary'

export type ButtonSize = 'lg' | 'md' | 'sm'

/**
 * The design system's classes of a `Button`, for every element the package draws as one: a
 * button, a link, a label's face, a menu's trigger. A component that is also a part of another
 * block adds that part's class after these.
 *
 * @param look.isFullWidth The one action that ends a single-column form or page spans the column
 *   (fvdpd3ps).
 */
export function buttonClass(look: {
  emphasis: ButtonEmphasis
  isFullWidth?: boolean
  size?: ButtonSize
}): string {
  let { emphasis, isFullWidth = false, size = 'md' } = look
  let classes = ['vdm-btn', `vdm-btn--${emphasis}`]
  if (size !== 'md') classes.push(`vdm-btn--${size}`)
  if (isFullWidth) classes.push('vdm-btn--full-width')
  return classes.join(' ')
}
