import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
  element?: 'div' | 'aside'
}

/**
 * Where a public page leads on once its own content ends, the last thing above
 * the footer: a line in the signature gradient and one or two ways on under it
 * (design 12a, 15a, 15c). It brings the space above itself.
 *
 * @param props.children - One or two `NextStep`s
 * @param props.element - `div` (default), or `aside` where the ways on do not
 * belong to the page's own content
 * @returns The closing of the page
 */
export const NextSteps = ({ children, element: Element = 'div' }: Props) => (
  <Element className={styles.steps}>{children}</Element>
)
