import { clsx } from 'clsx'
import type { ComponentProps } from 'react'

import { BaseButton } from '~/components/base-button'

import styles from './_styles.module.css'

export type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'

/** An outline's colour. */
export type Tone = 'neutral' | 'primary'

export type Size = 'sm' | 'md' | 'lg'

type Props = ComponentProps<'button'> & {
  variant?: Variant
  tone?: Tone
  size?: Size
}

/**
 * The design system's `Button`, one for the public web and the administration.
 *
 * @param props.variant - `primary` for the main action, `secondary` filled
 * amber, `outline` for a side action, `ghost` for Zrušit, `danger` for a
 * destructive action.
 * @param props.tone - The colour of an `outline`: `neutral` grey by default,
 * `primary` violet. The other variants carry their own.
 * @param props.size - `sm` in dialogs and toolbars, `md` by default, `lg` for
 * a prominent call to action.
 */
export const Button = ({
  children,
  className,
  variant = 'primary',
  tone = 'neutral',
  size = 'md',
  ...rest
}: Props) => (
  <BaseButton
    className={clsx(
      styles.button,
      styles[variant],
      tone === 'primary' && styles.tonePrimary,
      styles[size],
      className,
    )}
    {...rest}
  >
    {children}
  </BaseButton>
)
