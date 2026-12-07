import { getTextareaProps } from '@conform-to/react'
import { clsx } from 'clsx'
import type { ComponentProps } from 'react'

import { ErrorMessage } from '~/components/error-message'
import { ErrorMessageGroup } from '~/components/error-message-group'
import { useTextareaField } from '~/components/textarea-field'

import styles from './_styles.module.css'

type Props = ComponentProps<'textarea'>

/**
 * A `TextareaField`'s multi-line input, wired to its Conform field, with the
 * field's errors right under it. The field's id wins over one passed in, so
 * the label always points at it. It is described by the errors, then by any
 * ids passed in, then by the hint and the counter; the errors also switch it
 * to the error look.
 *
 * @returns The `<textarea>` and the field's errors
 */
export const TextareaFieldControl = ({ className, ...rest }: Props) => {
  const { field, errorId, hintId, counterId, hasErrors } = useTextareaField()
  const textareaProps = getTextareaProps(field)
  // Conform names the same `<id>-error`, so the ids are deduplicated. An id
  // with nothing rendered is ignored by the accessible description.
  const describedBy = [
    ...new Set(
      [
        hasErrors ? errorId : undefined,
        textareaProps['aria-describedby'],
        rest['aria-describedby'],
        hintId,
        counterId,
      ]
        .flatMap((ids) => ids?.split(' ') ?? [])
        .filter((id) => id !== ''),
    ),
  ].join(' ')

  return (
    <>
      <textarea
        {...textareaProps}
        {...rest}
        aria-describedby={describedBy}
        className={clsx(
          styles.control,
          hasErrors && styles.isInvalid,
          className,
        )}
        id={field.id}
      />
      <ErrorMessageGroup className={styles.errors} id={errorId}>
        {field.errors?.map((error, index) => (
          <ErrorMessage key={index}>{error}</ErrorMessage>
        ))}
      </ErrorMessageGroup>
    </>
  )
}
