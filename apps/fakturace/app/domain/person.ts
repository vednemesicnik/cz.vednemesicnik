import type { IssuerLabel, SignatureImage } from './invoice.ts'

export type PersonId = string

/**
 * Somebody who signed in, as a record of their own.
 *
 * It gives nobody a right: who may come in is the Workspace group's to say. It holds what belongs
 * to a person rather than to the association, their signature and the gender of *Vystavil*, and a
 * document copies both when it is issued (`docs/signature.md`).
 */
export type Person = {
  displayName: string
  /** In lower case, and the only thing a sign-in is matched by. */
  email: string
  id: PersonId
  /** *Vystavil* or *Vystavila*, chosen on Váš podpis. `DEFAULT_ISSUER_LABEL` until somebody does. */
  issuerLabel: IssuerLabel
  signature: SignatureImage | null
}

/**
 * Who issues a document.
 *
 * The name is what the document prints; the id is what the store finds the signature by, since two
 * people can share a name. The store reads the image itself, so a caller cannot hand over somebody
 * else's. `Editor` satisfies this, so a controller passes `context.auth.identity` as it is.
 */
export type Actor = {
  displayName: string
  id: PersonId
}

/** Somebody with a row in `people`, where their name and address are read when they are shown. */
export type PersonAuthor = { name: null; personId: PersonId }

/** Nobody signed in: the scheduler, the old spreadsheet, a record older than the link to a person. */
export type NamedAuthor = { name: string; personId: null }

/**
 * Who did something, as every record of it keeps them: a person or a name, never both, so that a
 * renamed account is called by its new name everywhere and a name is erased in one place.
 */
export type Author = NamedAuthor | PersonAuthor

/** The author somebody signed in is. Only the ID is taken, since an identity carries their roles. */
export function authorOf({ id }: Pick<Actor, 'id'>): PersonAuthor {
  return { name: null, personId: id }
}

export function namedAuthor(name: string): NamedAuthor {
  return { name, personId: null }
}

/** Whether both are the same person, or the same name where there is no person. */
export function isSameAuthor(left: Author, right: Author): boolean {
  return left.name === right.name && left.personId === right.personId
}
