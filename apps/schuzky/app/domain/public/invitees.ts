/*
 * What the new meeting's invitee picker (`12a`, `12b`) and the server both say about the invitees:
 * the limit, an address's shape and the counts in words. In `public/`, since the picker draws the
 * same sentences in the browser as the server does before it hydrates.
 */

import { counted, emailsText, peopleDative } from './counts.ts'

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

/** The longest address a mail server accepts in a path (RFC 5321). */
const MAX_ADDRESS_LENGTH = 254

/**
 * Whether the text has the shape of an address: one `@`, something before it, a dot after it, no
 * whitespace and at most 254 characters. Loose on purpose; the kit's `isEmailShaped` is the same
 * test on the server. The length is checked first, so that the pattern only ever reads a short text.
 */
export function isAddressShaped(value: string): boolean {
  return value.length <= MAX_ADDRESS_LENGTH && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

/** Whether a lower-cased address is on the domain, given without the `@`. */
export function isOnDomainOf(email: string, domain: string): boolean {
  return domain !== '' && email.endsWith(`@${domain}`)
}

/** `9 pozvaných včetně vás`, under the field (`12a`). */
export function invitedCountText(count: number): string {
  return `${count} ${counted(count, 'pozvaný', 'pozvaní', 'pozvaných')} včetně vás`
}

/**
 * Who of the invitees has an account on the domain, whose calendars the date rows count, and who
 * votes through a personal link (`12a`). The organiser is always among the former, so a lone one is
 * the reader.
 */
export function accountsText(domainCount: number, guestCount: number): string {
  let domainPart =
    domainCount === 0
      ? ''
      : `${domainCount} ${counted(domainCount, 'pozvaný má', 'pozvaní mají', 'pozvaných má')} účet na doméně. ${domainCount === 1 ? 'Jste to vy.' : 'Pokud sdílejí kalendář, uvidíte u termínů jejich obsazenost.'}`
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

/** Somebody the choices bring, and the group they come with. */
export type ChosenPerson = InvitedPerson & { viaGroup: string | null }

/**
 * Everybody the choices bring, each once: people by their address, groups by the members known so
 * far. The first group that brings somebody is the one named.
 */
export function everyoneChosen(choices: readonly InviteeChoice[]): ChosenPerson[] {
  let seen = new Map<string, ChosenPerson>()
  for (let choice of choices) {
    if (choice.kind === 'person') {
      let { email, name } = choice
      if (!seen.has(email)) seen.set(email, { email, name, viaGroup: null })
      continue
    }
    for (let member of choice.members ?? []) {
      let email = normalizeAddress(member.email)
      if (!seen.has(email)) seen.set(email, { email, name: member.name, viaGroup: choice.email })
    }
  }
  return [...seen.values()]
}

/** Everybody a new meeting invites, the organiser first (`12a`). */
export function everyoneInvited(
  organiser: InvitedPerson,
  choices: readonly InviteeChoice[],
): ChosenPerson[] {
  let others = everyoneChosen(choices).filter((person) => person.email !== organiser.email)
  return [{ ...organiser, viaGroup: null }, ...others]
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

/*
 * _Pozvat další_ (`14l`, `14m`): who of the selection is new to the meeting and who is invited
 * already, which anybody may be without it being an error.
 */

/** Beside a person and on their chip. */
export const INVITED_NOTE = 'už mezi pozvanými'

/** `4 lidé · 1 už mezi pozvanými` on a group's chip. */
export function groupChipText(members: number, already: number): string {
  if (already === 0) return peopleText(members)
  return `${peopleText(members)} · ${already === members ? 'všichni' : already} ${INVITED_NOTE}`
}

/** `1 nového člověka`, `3 nové lidi`, `5 nových lidí`, as an object. */
function newPeopleText(count: number): string {
  return `${count} ${counted(count, 'nového člověka', 'nové lidi', 'nových lidí')}`
}

/** How many people still fit into a meeting that has `invited`. */
export function roomText(invited: number): string {
  let room = MAX_INVITEES - invited
  return `Přidat můžete ještě ${room} ${counted(room, 'člověka', 'lidi', 'lidí')}.`
}

/** At the field: the selection brings more new people than fit; a group is never invited in part. */
export function tooManyText(invited: number, isGroupChosen: boolean): string {
  let limit = `Přidejte nejvýš ${newPeopleText(MAX_INVITEES - invited)}. Schůzka může mít nejvýš ${MAX_INVITEES} pozvaných.`
  return isGroupChosen ? `${limit} Místo skupiny můžete zadat jednotlivé e-mailové adresy.` : limit
}

export const FULL_MESSAGE = `Schůzka už má ${MAX_INVITEES} pozvaných a víc jich mít nemůže.`

/** Why a selection of nothing but empty groups invites nobody. */
export function emptyGroupsText(groups: number): string {
  return groups === 1 ? 'Vybraná skupina je prázdná.' : 'Vybrané skupiny jsou prázdné.'
}

/** What sending the selection would do, for the box under the field. */
export type InvitePreview = {
  /** Chosen people the meeting invites already. */
  already: number
  /** Chosen people new to it. */
  fresh: number
  /** Chosen groups, empty ones included. */
  groups: number
  /** Everybody it invites now, the organiser included. */
  invited: number
  /** E-mails the organiser may still send today. */
  remainingEmails: number
}

/** The box while a group's members are not known. */
export const PREVIEW_UNKNOWN = 'Počet nově pozvaných teď nelze určit'

/** The box under the field: whom the invitation goes to, and what is worth knowing about it. */
export function previewText({ already, fresh, groups, invited, remainingEmails }: InvitePreview): {
  note?: string
  title: string
} {
  if (fresh === 0) {
    return {
      note: already === 0 ? emptyGroupsText(groups) : 'Všichni z výběru už mezi pozvanými jsou.',
      title: 'Pozvánka neodejde nikomu',
    }
  }
  let isTooMany = invited + fresh > MAX_INVITEES
  let isOverCap = fresh > remainingEmails
  let outcome = isTooMany
    ? roomText(invited)
    : isOverCap
      ? `Dnes můžete poslat ještě ${emailsText(remainingEmails)}.`
      : `Pozvaných pak bude ${invited + fresh} včetně vás.`
  let areAlready = `Mezi pozvanými už ${counted(already, 'je', 'jsou', 'je')} ${peopleText(already)} z výběru.`
  return {
    note: already === 0 ? outcome : `${areAlready} ${outcome}`,
    /* Past either limit nothing leaves, not even a part, so the title promises no e-mail. */
    title:
      isTooMany || isOverCap
        ? `${counted(fresh, 'Vybrán je', 'Vybráni jsou', 'Vybráno je')} ${fresh} ${counted(fresh, 'nový člověk', 'noví lidé', 'nových lidí')}`
        : `Pozvánka odejde ${peopleDative(fresh)}`,
  }
}
