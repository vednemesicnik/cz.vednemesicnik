import type { ReactNode } from 'react'

import styles from './_styles.module.css'

type Props = {
  children: ReactNode
  isMissing: boolean
}

/**
 * The amount under the QR code, whose frame announces it.
 *
 * @param props.children - The amount the code carries, or a dash without one
 * @param props.isMissing - The dash is quieter and not read out
 */
export const DonationQrAmount = ({ children, isMissing }: Props) => {
  return (
    <p
      aria-hidden={isMissing || undefined}
      className={styles.donationAmount}
      data-missing={isMissing || undefined}
    >
      {children}
    </p>
  )
}
