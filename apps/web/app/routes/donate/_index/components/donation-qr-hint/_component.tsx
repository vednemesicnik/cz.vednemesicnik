import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
}

/** How to use the QR code. Rendered only when there is one. */
export const DonationQrHint = ({ children }: Props) => {
  return <p className={styles.qrHint}>{children}</p>
}
