import type { FieldMetadata } from '@conform-to/react'
import { clsx } from 'clsx'
import { createContext, type ReactNode, useContext } from 'react'
import styles from './_styles.module.css'

type TextareaFieldContextValue = {
  field: FieldMetadata<string | undefined>
  errorId: string
  hintId: string
  counterId: string
  hasErrors: boolean
}

const Context = createContext<TextareaFieldContextValue | undefined>(undefined)

type Props<FieldType extends string | undefined = string> = {
  children: ReactNode
  field: FieldMetadata<FieldType>
  className?: string
}

/**
 * A field's label, a multi-line input, the errors right under it, then the
 * hint, which stays beside an error; an optional counter sits at the end of
 * the first row under the input (design 28c, 29b). The field owns the Conform
 * field, so its parts share its id. `TextareaFieldControl` renders the errors
 * after the textarea and is described by them first, then by its
 * `TextareaFieldHint` and `TextareaFieldCounter`.
 *
 * @example
 * ```tsx
 * <TextareaField field={fields.perex}>
 *   <TextareaFieldLabel>Perex</TextareaFieldLabel>
 *   <TextareaFieldControl rows={3} />
 *   <TextareaFieldHint>Krátké shrnutí pod názvem.</TextareaFieldHint>
 *   <TextareaFieldCounter>{`${length} / 160`}</TextareaFieldCounter>
 * </TextareaField>
 * ```
 *
 * @param props.children - The label, the control, then an optional hint and
 * counter
 * @param props.field - The Conform field; its errors show right under the
 * textarea, before the hint.
 * @returns The field's `<section>`
 */
export const TextareaField = <FieldType extends string | undefined = string>({
  children,
  field,
  className,
}: Props<FieldType>) => {
  const hasErrors = field.errors !== undefined && field.errors.length > 0

  return (
    <Context.Provider
      value={{
        counterId: `${field.id}-counter`,
        errorId: `${field.id}-error`,
        field: field as FieldMetadata<string | undefined>,
        hasErrors,
        hintId: `${field.id}-hint`,
      }}
    >
      <section className={clsx(styles.container, className)}>
        {children}
      </section>
    </Context.Provider>
  )
}

/**
 * What the field shares with its parts: the Conform field, the errors', the
 * hint's and the counter's ids, and whether it has errors.
 *
 * @returns The textarea field's context
 */
export const useTextareaField = () => {
  const context = useContext(Context)

  if (context === undefined) {
    throw new Error('useTextareaField must be used within a TextareaField')
  }

  return context
}
