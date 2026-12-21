/** A text field of a submitted form, trimmed; `''` for one that is missing or is a file. */
export function formText(form: FormData, name: string): string {
  let value = form.get(name)
  return typeof value === 'string' ? value.trim() : ''
}
