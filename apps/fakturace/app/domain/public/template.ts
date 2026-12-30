/**
 * Substitutes `{placeholder}` throughout the template.
 *
 * Unknown names are left as they were typed rather than blanked. A settings field
 * with a typo in it should show the typo, not silently swallow a sentence — the
 * person can then see what went wrong and fix it.
 */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(values, name) ? (values[name] ?? match) : match,
  )
}
