/** Why an answer was refused, with what was sent. */
export type Refusal = {
  /** The field of the dialog the sentence stands under. */
  field: string
  message: string
  submitted: FormData
}

/** What the fields of a dialog show, asked for the first time or after a refusal. */
export function readRefusal(refusal: Refusal | undefined): {
  errorOf: (field: string) => string | undefined
  typed: (field: string, drawn: string) => string
} {
  return {
    errorOf: (field) => (refusal?.field === field ? refusal.message : undefined),
    typed: (field, drawn) =>
      refusal === undefined ? drawn : String(refusal.submitted.get(field) ?? drawn),
  }
}
