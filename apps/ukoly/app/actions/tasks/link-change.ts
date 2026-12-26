import type { TaskInput } from '../../domain/public/task-form.ts'
import { ADD_LINK_INTENT, removeLinkIntent } from './public/task-form-fields.ts'
import type { TaskFormProps } from './public/task-form.tsx'

/**
 * What _Přidat odkaz_ or _Odebrat_ asks of a form sent without the browser's runtime: the form with
 * the card added or gone, and where to go on in it. `null` for a form sent to be saved, which names
 * no `intent`; one that names a card the form does not have comes back as it is.
 */
export function readLinkChange(
  form: FormData,
  values: TaskInput,
): { focus: TaskFormProps['focus']; values: TaskInput } | null {
  let intent = form.get('intent')
  if (intent === null) return null
  if (intent === ADD_LINK_INTENT) {
    let links = [...values.links, { label: '', url: '' }]
    return { focus: { card: links.length, part: 'url' }, values: { ...values, links } }
  }
  let removed = values.links.findIndex((_, index) => intent === removeLinkIntent(index + 1))
  if (removed === -1) return { focus: null, values }
  let links = values.links.filter((_, index) => index !== removed)
  /* To the card that took its place, else the last one, else the button that adds one. */
  return {
    focus:
      links.length === 0
        ? 'add-link'
        : { card: Math.min(removed + 1, links.length), part: 'title' },
    values: { ...values, links },
  }
}
