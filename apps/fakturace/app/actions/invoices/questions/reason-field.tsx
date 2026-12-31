import { CountedTextarea } from '@vednemesicnik/ui/public/counted-textarea/component.tsx'
import type { Handle } from 'remix/component'

import { REASON_MAX_LENGTH } from '../../../domain/act-reason.ts'

export type ReasonFieldProps = {
  error?: string
  hint: string
  isRequired?: boolean
  label: string
  name: string
  value: string
}

/** Why the act is done, as its history keeps it. A refused one has the focus. */
export function ReasonField(handle: Handle<ReasonFieldProps>) {
  return () => {
    let { error, hint, isRequired, label, name, value } = handle.props
    return (
      <CountedTextarea
        autofocus={error !== undefined}
        defaultValue={value}
        error={error}
        hint={hint}
        id={`act-${name}`}
        isRequired={isRequired}
        label={label}
        limit={REASON_MAX_LENGTH}
        name={name}
        rows={3}
      />
    )
  }
}
