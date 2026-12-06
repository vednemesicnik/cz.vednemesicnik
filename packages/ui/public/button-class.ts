/** How a button is drawn: a filled shape, a 2px line, or neither (qc3ww1ah). */
export type ButtonVariant = 'ghost' | 'outline' | 'solid'

/**
 * A button's colour, which every variant takes (qc3ww1ah). `danger` is for an action that removes
 * or refuses what exists outside the form being filled: access, a request, a record.
 */
export type ButtonTone = 'danger' | 'neutral' | 'primary' | 'secondary'

export type ButtonSize = 'lg' | 'md' | 'sm'

export type ButtonLook = {
  /** The one action that ends a single-column form or page spans the column (fvdpd3ps). */
  isFullWidth?: boolean
  size?: ButtonSize
  /** `primary` for a solid, `neutral` for an outline or a ghost, unless given. */
  tone?: ButtonTone
  /** `solid` unless given. */
  variant?: ButtonVariant
}

/**
 * The design system's classes of a `Button`, for every element the package draws as one: a
 * button, a link, a label's face, a menu's trigger. A component that is also a part of another
 * block adds that part's class after these. A solid has no class of its own, and a neutral
 * outline or ghost no class of its tone.
 */
export function buttonClass(look: ButtonLook): string {
  let { isFullWidth = false, size = 'md', variant = 'solid' } = look
  let tone = look.tone ?? (variant === 'solid' ? 'primary' : 'neutral')
  let classes = ['vdm-btn']
  if (variant !== 'solid') classes.push(`vdm-btn--${variant}`)
  if (variant === 'solid' || tone !== 'neutral') classes.push(`vdm-btn--${tone}`)
  if (size !== 'md') classes.push(`vdm-btn--${size}`)
  if (isFullWidth) classes.push('vdm-btn--full-width')
  return classes.join(' ')
}
