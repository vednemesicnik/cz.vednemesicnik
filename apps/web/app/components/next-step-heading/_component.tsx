import type { ReactNode } from 'react'

import { Heading } from '~/components/heading'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
}

/**
 * A `NextStep`'s heading, an `h2`.
 *
 * @param props.children - The heading, e.g. „Členství ve spolku“
 * @returns The heading
 */
export const NextStepHeading = ({ children }: Props) => (
  <Heading className={styles.heading} level={2}>
    {children}
  </Heading>
)
