import { clsx } from 'clsx'
import { createContext, type ReactNode, useContext } from 'react'

import styles from './_styles.module.css'

type TextFieldSize = 'md' | 'sm'

type TextFieldContextValue = {
  inputId: string
  errorId: string
  hintId: string
  required: boolean
  errors: ReactNode[] | undefined
  hasErrors: boolean
  size: TextFieldSize
}

const Context = createContext<TextFieldContextValue | undefined>(undefined)

type Props = {
  children: ReactNode
  id: string
  required?: boolean
  errors?: ReactNode[]
  /** `sm`: the field of an image tile, 12 px label and a 13 px input (24b). */
  size?: TextFieldSize
  className?: string
}

/**
 * The design system's `TextField` (components/forms/TextField, FormSet): a
 * label, a single-line input, the errors right under it, then a hint, which
 * stays beside an error; 6 px apart. No row is reserved for errors. The field
 * owns the input's id and whether it is required, so the label and the input
 * can't disagree. `TextFieldControl` renders the errors after the input and is
 * described by them first, then by its `TextFieldHint`.
 *
 * @example
 * ```tsx
 * <TextField errors={fields.name.errors} id={fields.name.id} required={fields.name.required}>
 *   <TextFieldLabel>Název</TextFieldLabel>
 *   <TextFieldControl {...getInputProps(fields.name, { type: 'text' })} />
 *   <TextFieldHint>Bez roku. Rok se k názvu přidá automaticky.</TextFieldHint>
 * </TextField>
 * ```
 *
 * @param props.children - The label, the control and an optional hint
 * @param props.id - The input's id, which the label points at
 * @param props.required - Marks the label and makes the input required
 * @param props.errors - Messages shown right under the input, before the
 * hint; they switch the input to the error look.
 * @param props.className - Goes on the field, not the input (as in the design
 * system), e.g. to place it in a grid.
 * @returns The field's `<div>`
 */
export const TextField = ({
  children,
  id,
  required = false,
  errors,
  size = 'md',
  className,
}: Props) => {
  const hasErrors = errors !== undefined && errors.length > 0

  return (
    <Context.Provider
      value={{
        errorId: `${id}-error`,
        errors,
        hasErrors,
        hintId: `${id}-hint`,
        inputId: id,
        required,
        size,
      }}
    >
      <div className={clsx(styles.field, styles[size], className)}>
        {children}
      </div>
    </Context.Provider>
  )
}

/**
 * What the field shares with its parts: the input's, the errors' and the
 * hint's ids, whether the input is required, its errors and the size.
 *
 * @returns The text field's context
 */
export const useTextField = () => {
  const context = useContext(Context)

  if (context === undefined) {
    throw new Error('useTextField must be used within a TextField')
  }

  return context
}
