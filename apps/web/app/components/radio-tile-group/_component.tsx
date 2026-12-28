import { clsx } from 'clsx'
import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
  className?: string
}

/**
 * The grid of a choice of one shown as tiles, two to a row: the design
 * system's `RadioOptionGroup` with `variant="tile"` (15f). It names nothing
 * itself, so it goes inside a fieldset whose legend names the choice.
 *
 * @example
 * ```tsx
 * <RadioGroup>
 *   <RadioGroupLegend>Výše daru</RadioGroupLegend>
 *   <RadioTileGroup>
 *     <RadioTile name={'amount'} value={300}>300 Kč</RadioTile>
 *   </RadioTileGroup>
 * </RadioGroup>
 * ```
 *
 * @param props.children - The {@link RadioTile}s
 */
export const RadioTileGroup = ({ children, className }: Props) => (
  <div className={clsx(styles.group, className)}>{children}</div>
)
