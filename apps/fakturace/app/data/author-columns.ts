import { type Author, namedAuthor } from '../domain/person.ts'

/*
 * Who did something, between the domain and the two columns that hold it: the ID of their row in
 * `people`, or a name where there is no person. The schema fills one of the two, never both.
 */

export function authorFrom(name: string | null, personId: string | null): Author {
  if (personId !== null) return { name: null, personId }
  if (name === null) throw new Error('A row says something was done and not by whom.')
  return namedAuthor(name)
}
