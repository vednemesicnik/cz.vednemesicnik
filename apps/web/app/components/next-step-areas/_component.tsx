import { clsx } from 'clsx'
import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
  className?: string
}

/**
 * The grid the ways on from a page stand in (design 15c): two equal columns
 * across the page, one on a phone. A lone area takes the first column at the
 * width it keeps beside a second one. The space above is the caller's.
 *
 * @param props.children - The `NextStepArea`s
 * @returns The grid
 */
export const NextStepAreas = ({ children, className }: Props) => (
  <div className={clsx(styles.areas, className)}>{children}</div>
)
