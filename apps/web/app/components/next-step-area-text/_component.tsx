import type { ReactNode } from 'react'

import { Paragraph } from '~/components/paragraph'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
}

/**
 * A `NextStepArea`'s sentence, smaller and quieter than the page's text.
 *
 * @param props.children - The sentence
 * @returns The paragraph
 */
export const NextStepAreaText = ({ children }: Props) => (
  <Paragraph className={styles.text}>{children}</Paragraph>
)
