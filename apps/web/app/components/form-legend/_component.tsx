import { clsx } from 'clsx'

import { VisuallyHidden } from '~/components/visually-hidden'

import styles from './_styles.module.css'

type Props = {
  className?: string
}

/**
 * What the asterisk means, before a form's first field (design system's
 * `.vdm-form__legend`), worded as the Remix apps' `RequiredLegend`. The
 * asterisk is hidden from a screen reader, which would skip it or read it in
 * the wrong case, and the word „hvězdičkou“ stands in for it, so the reader
 * hears the whole sentence.
 */
export const FormLegend = ({ className }: Props) => (
  <p className={clsx(styles.legend, className)}>
    Pole označená{' '}
    <span aria-hidden={true} className={styles.mark}>
      *
    </span>
    <VisuallyHidden>hvězdičkou</VisuallyHidden> jsou povinná.
  </p>
)
