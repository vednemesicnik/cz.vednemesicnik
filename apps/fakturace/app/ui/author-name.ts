import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import type { PersonNameProps } from '@vednemesicnik/ui/public/person-name/component.tsx'

import type { Author } from '../domain/person.ts'

/** What to call whoever did something: a person as they are called today, a name as it was kept. */
export function authorName(author: Author, personNames: PersonNames): PersonNameProps {
  if (author.personId === null) return { email: null, name: author.name }

  let name = personNames.get(author.personId)
  if (name === undefined) throw new Error('An author has no row in people.')
  return name
}
