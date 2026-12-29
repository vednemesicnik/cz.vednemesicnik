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
