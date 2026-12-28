import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
  isVisible: boolean
}

/**
 * How to use the QR code.
 *
 * @param props.isVisible - `false` while there is no code; the hint then
 *   keeps its place, so nothing under it moves
 */

export const DonationQrHint = ({ children, isVisible }: Props) => {
  return (
    <p className={styles.qrHint} data-invisible={!isVisible || undefined}>
      {children}
    </p>
  )
}
