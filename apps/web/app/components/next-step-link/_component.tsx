import type { ReactNode } from 'react'

import { LinkButton } from '~/components/link-button'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
  to: string
}

/**
 * A `NextStep`'s link, opened in the same tab. Always an outline button, since a
 * solid one would make its way on the page's main action (design 12a).
 *
 * @param props.children - The button's label, e.g. „Vyplnit přihlášku“
 * @param props.to - The page it leads to, a whole address outside the website
 * @returns The link
 */
export const NextStepLink = ({ children, to }: Props) => (
  <LinkButton
    className={styles.link}
    to={to}
    tone={'primary'}
    variant={'outline'}
  >
    {children}
  </LinkButton>
)
