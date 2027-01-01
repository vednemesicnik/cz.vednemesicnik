import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
}

/**
 * One way on in `NextSteps`: a heading, a sentence and a link, or an address in
 * the sentence. The `section` stays unnamed, so it does not become a landmark.
 *
 * @param props.children - `NextStepHeading`, `NextStepText` and optionally
 * `NextStepLink`
 * @returns The way on
 */
export const NextStep = ({ children }: Props) => (
  <section className={styles.step}>{children}</section>
)
