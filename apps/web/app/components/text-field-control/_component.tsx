import { clsx } from 'clsx'
import type { ComponentProps } from 'react'

import { ErrorMessage } from '~/components/error-message'
import { ErrorMessageGroup } from '~/components/error-message-group'
import { useTextField } from '~/components/text-field'

import styles from './_styles.module.css'

type Props = Omit<ComponentProps<'input'>, 'size'>

/**
 * A `TextField`'s single-line input, with the field's errors right under it.
 * The field's id and `required` win over any passed in (e.g. by Conform's
 * `getInputProps`), so the label always points at it. It is described by the
 * errors, then by any ids passed in, then by the hint; the errors also switch
 * it to the error look.
 *
 * @returns The `<input>` and the field's errors
 */
export const TextFieldControl = ({ className, ...rest }: Props) => {
  const { inputId, errorId, hintId, required, errors, hasErrors, size } =
    useTextField()
  // Conform passes the same `<id>-error`, so the ids are deduplicated. An id
  // with no hint rendered is ignored by the accessible description.
  const describedBy = [
    ...new Set(
      [hasErrors ? errorId : undefined, rest['aria-describedby'], hintId]
        .flatMap((ids) => ids?.split(' ') ?? [])
        .filter((id) => id !== ''),
    ),
  ].join(' ')

  return (
    <>
      <input
        className={clsx(
          styles.control,
          size === 'sm' && styles.sm,
          hasErrors && styles.isInvalid,
          className,
        )}
        {...rest}
        aria-describedby={describedBy}
        aria-invalid={rest['aria-invalid'] ?? (hasErrors || undefined)}
        id={inputId}
        required={required}
      />
      <ErrorMessageGroup id={errorId}>
        {errors?.map((error, index) => (
          <ErrorMessage key={index}>{error}</ErrorMessage>
        ))}
      </ErrorMessageGroup>
    </>
  )
}
