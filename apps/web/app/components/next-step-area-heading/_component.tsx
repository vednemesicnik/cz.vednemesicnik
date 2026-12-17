import type { ReactNode } from 'react'

import { Heading } from '~/components/heading'
import { useNextStepArea } from '~/components/next-step-area'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
}

/**
 * A `NextStepArea`'s heading, an `h2`; an `aside` area is named by it.
 *
 * @param props.children - The heading, e.g. „Členství ve spolku“
 * @returns The heading
 */
export const NextStepAreaHeading = ({ children }: Props) => {
  const { headingId } = useNextStepArea()

  return (
    <Heading className={styles.heading} id={headingId} level={2}>
      {children}
    </Heading>
  )
}
