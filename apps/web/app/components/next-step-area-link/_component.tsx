import type { ReactNode } from 'react'

import { LinkButton } from '~/components/link-button'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
  to: string
}

/**
 * A `NextStepArea`'s way on, an outline button that is a link opened in the
 * same tab (design 15c).
 *
 * @param props.children - The button's label, e.g. „Vyplnit přihlášku“
 * @param props.to - The page it leads to, a whole address outside the website
 * @returns The link
 */
export const NextStepAreaLink = ({ children, to }: Props) => (
  <LinkButton className={styles.link} to={to} variant={'outline'}>
    {children}
  </LinkButton>
)
