import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
}

/** What to do for a QR code to show, at the code's own size. */
export const DonationQrPlaceholder = ({ children }: Props) => {
  return <p className={styles.placeholder}>{children}</p>
}
