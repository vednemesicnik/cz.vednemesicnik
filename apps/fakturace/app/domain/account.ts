/**
 * The person behind the sign-in, as a record of its own.
 *
 * Not a permission and never consulted as one: who may come in is decided by the
 * Workspace group on every request that is older than `AUTHORIZATION_TTL_MS`, and an
 * account row neither grants access nor survives being asked for it. It exists so that
 * something can belong to a person rather than to the association — the signature and the
 * gender of *Vystavil* are the first two — and so that a sign-in has something to be
 * listed under.
 *
 * **It is a source of data for a document, never the document's copy of it.** What a
 * document needs it reads from here once — the signature and the label at the moment it is
 * issued — and then keeps for itself, the same separation `issuing_parties` already makes.
 * That is what allows an account to be deleted without an issued document losing anything.
 */

import type { IssuerLabel, SignatureImage } from './invoice.ts'

/**
 * The only value `account_connections.provider` ever holds.
 *
 * A constant rather than a literal at each call site, because it is the other half of a
 * primary key: a typo in one of the two places that write it would mint a second account
 * for somebody who already has one, and nothing would report it.
 */
export const GOOGLE_PROVIDER = 'google'

export type AccountId = string

export type Account = {
  displayName: string
  email: string
  id: AccountId
  /** *Vystavil* or *Vystavila*, chosen on Váš účet. `DEFAULT_ISSUER_LABEL` until somebody does. */
  issuerLabel: IssuerLabel
  signature: SignatureImage | null
}

/**
 * Who is writing a document, for the four methods that stamp an issuing party onto one.
 *
 * The name is what the document prints; the id is what the store finds the signature by.
 * Both, rather than the name alone, because two people can share a name and nobody's
 * signature may be chosen by a string somebody typed. The store reads the image itself, so
 * a caller cannot hand over somebody else's.
 *
 * `Editor` satisfies this structurally, which is what lets a controller pass
 * `context.auth.identity` straight through.
 */
export type Actor = {
  displayName: string
  id: AccountId
}

/**
 * What an account is created and kept up to date from.
 *
 * `providerId` is Google's `sub`, and it is the only thing an account is found by: the
 * address on it is whatever Workspace says today, the subject is the same string after a
 * rename. Matching on the address as well would not be a kindness — an address that moves
 * to a new colleague would hand them the account it used to belong to.
 */
export type GoogleAccountProfile = {
  displayName: string
  email: string
  providerId: string
}
