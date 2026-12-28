import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
}

/** How to use the QR code; there is none to use without a code. */
export const DonationQrHint = ({ children }: Props) => {
  return <p className={styles.qrHint}>{children}</p>
}
