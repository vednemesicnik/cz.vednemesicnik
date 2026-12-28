import { VisuallyHidden } from '~/components/visually-hidden'

import styles from './_styles.module.css'

type Props = {
  amount: number
  isLoading: boolean
  src: string
}

/** The QR code of a gift, or a spinner until its amount settles. */
export const DonationQrImage = ({ amount, isLoading, src }: Props) => {
  if (isLoading) {
    return (
      <div className={styles.qrLoader}>
        <span aria-hidden={true} className={styles.spinner} />
        <VisuallyHidden>Načítám QR kód</VisuallyHidden>
      </div>
    )
  }

  // Keyed, so the code of another amount never stays up while this one loads.
  return (
    <img
      alt={`QR kód pro platbu ${amount.toLocaleString('cs-CZ')} Kč`}
      className={styles.qrImage}
      height={200}
      key={src}
      src={src}
      width={200}
    />
  )
}
