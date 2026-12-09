/*
 * What the new meeting's invitee picker (`12a`, `12b`) and the server both say about the invitees:
 * the limit, an address's shape and the counts in words. In `public/`, since the picker draws the
 * same sentences in the browser as the server does before it hydrates.
 */

/** At most this many invitees a meeting, the organiser included (`security.md` § The app as a mailer). */
export const MAX_INVITEES = 60

/** The form's fields for who is invited, which the picker writes and the server reads. */
export const INVITEE_FIELDS = {
  group: 'group',
  invitee: 'invitee',
  typed: 'invitees_typed',
} as const

/** Somebody invited by name or address, or one member of a group. */
export type InvitedPerson = { email: string; name: string | null }

/** One chip of the picker: a person, a guest's address, or a group still to expand. */
export type InviteeChoice =
  | { email: string; kind: 'person'; name: string | null }
  | {
      email: string
      kind: 'group'
      /** Its members as the directory last listed them; `null` while nobody asked. */
      members: readonly InvitedPerson[] | null
      name: string | null
    }

/** Addresses are compared lower-cased and trimmed, as Google compares them. */
export function normalizeAddress(value: string): string {
  return value.trim().toLowerCase()
}

/**
 * Whether the text has the shape of an address: one `@`, something before it, a dot after it and
 * no whitespace. Loose on purpose; the kit's `isEmailShaped` is the same test on the server.
 */
export function isAddressShaped(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

/** Whether a lower-cased address is on the domain, given without the `@`. */
export function isOnDomainOf(email: string, domain: string): boolean {
  return domain !== '' && email.endsWith(`@${domain}`)
}

/** The Czech form of a noun after a count: one, two to four, five and more. */
function counted(count: number, one: string, few: string, many: string): string {
  if (count === 1) return one
  if (count >= 2 && count <= 4) return few
  return many
}

/** `9 pozvaných včetně vás`, under the field (`12a`). */
export function invitedCountText(count: number): string {
  return `${count} ${counted(count, 'pozvaný', 'pozvaní', 'pozvaných')} včetně vás`
}

/**
 * Who of the invitees has an account on the domain and who votes through a personal link (`12a`).
 * The sentence about free/busy comes with the column it explains.
 */
export function accountsText(domainCount: number, guestCount: number): string {
  let domainPart =
    domainCount === 0
      ? ''
      : `${domainCount} ${counted(domainCount, 'pozvaný má', 'pozvaní mají', 'pozvaných má')} účet na doméně.`
  let guestPart =
    guestCount === 0
      ? ''
      : `${guestCount} ${counted(guestCount, 'host hlasuje', 'hosté hlasují', 'hostů hlasuje')} přes osobní odkaz z e-mailu.`
  return [domainPart, guestPart].filter((part) => part !== '').join(' ')
}

/** `7 lidí` on a group's chip (`12a`). */
export function peopleText(count: number): string {
  return `${count} ${counted(count, 'člověk', 'lidé', 'lidí')}`
}

/** `skupina · 7 členů` under a group in the suggestions (`12b`). */
export function groupMembersText(count: number): string {
  return `skupina · ${count} ${counted(count, 'člen', 'členové', 'členů')}`
}

/** The note under somebody without an account in the expanded list (`12b`). */
export const GUEST_NOTE = 'bez účtu na doméně · hlasuje přes osobní odkaz'

/**
 * Everybody the choices invite, each once, the organiser first: people by their address, groups
 * by the members known so far. The first group that brings somebody is the one named.
 */
export function everyoneInvited(
  organiser: InvitedPerson,
  choices: readonly InviteeChoice[],
): { email: string; name: string | null; viaGroup: string | null }[] {
  let seen = new Map<string, { email: string; name: string | null; viaGroup: string | null }>()
  seen.set(organiser.email, { ...organiser, viaGroup: null })
  for (let choice of choices) {
    if (choice.kind === 'person') {
      if (!seen.has(choice.email)) seen.set(choice.email, { ...choice, viaGroup: null })
      continue
    }
    for (let member of choice.members ?? []) {
      let email = normalizeAddress(member.email)
      if (!seen.has(email)) seen.set(email, { email, name: member.name, viaGroup: choice.email })
    }
  }
  return [...seen.values()]
}

/** A group among the suggestions, with how many members it has now. */
export type SuggestedGroup = { email: string; memberCount: number; name: string | null }

/** What the directory endpoint answers a search, `?q=`. */
export type SuggestionsAnswer =
  | { groups: SuggestedGroup[]; people: InvitedPerson[]; status: 'ok' }
  | { status: 'unavailable' }

/** What the directory endpoint answers for a group's members, `?group=`. */
export type MembersAnswer =
  | { members: InvitedPerson[]; name: string | null; status: 'ok' }
  | { status: 'unavailable' | 'unknown-group' }

/** The fewest characters a search needs before the directory is asked. */
export const MIN_QUERY = 2

/** The suggestions under the field: at most this many people. */
export const MAX_SUGGESTED_PEOPLE = 10

/** The warning over the field while the directory does not answer (`12a`). */
export const DIRECTORY_DOWN_MESSAGE =
  'Zadejte e-mailovou adresu ručně. Adresář spolku teď není dostupný.'
