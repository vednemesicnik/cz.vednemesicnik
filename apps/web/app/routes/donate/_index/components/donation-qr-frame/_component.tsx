import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
}

/**
 * The gradient frame that holds the QR code or what stands in its place. It
 * announces the swap, so it stays mounted while its content changes.
 *
 * @param props.children - `DonationQrImage` or `DonationQrPlaceholder`
 */
export const DonationQrFrame = ({ children }: Props) => {
  return (
    <div className={styles.frame} role={'status'}>
      {children}
    </div>
  )
}
