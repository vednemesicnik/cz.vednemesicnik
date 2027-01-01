import type { ReactNode } from 'react'

import { Paragraph } from '~/components/paragraph'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
}

/**
 * A `NextStep`'s sentence, smaller and quieter than the page's text.
 *
 * @param props.children - The sentence
 * @returns The paragraph
 */
export const NextStepText = ({ children }: Props) => (
  <Paragraph className={styles.text}>{children}</Paragraph>
)
