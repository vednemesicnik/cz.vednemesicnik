import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
}

/**
 * The links page's card, white in both colour schemes, so everything on it
 * takes the light values of the semantic tokens.
 *
 * @param props.children - `Header`, `Content`, then `Footer`.
 */
export const Card = ({ children }: Props) => (
  <div className={styles.container} data-color-scheme={'light'}>
    {children}
  </div>
)
