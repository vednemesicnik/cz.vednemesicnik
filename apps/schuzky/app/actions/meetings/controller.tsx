import { randomBytes } from 'node:crypto'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { canOrganise } from '../../auth/organiser.server.ts'
import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type {
  Meeting,
  MeetingInvitee,
  MeetingStore,
  NewInvitee,
  VoteValue,
} from '../../data/meetings.server.ts'
import type { NoticeStore } from '../../data/notices.server.ts'
import type { UserStore } from '../../data/users.server.ts'
import type { Directory } from '../../directory/directory.server.ts'
import {
  checkMeetingForm,
  type MeetingFormErrors,
  type MeetingFormValues,
  MESSAGES,
  typedAddresses,
} from '../../domain/meeting-form.ts'
import {
  everyoneInvited,
  type InvitedPerson,
  type InviteeChoice,
  isAddressShaped,
  isOnDomainOf,
  MAX_INVITEES,
  MAX_SUGGESTED_PEOPLE,
  type MembersAnswer,
  MIN_QUERY,
  normalizeAddress,
  type SuggestionsAnswer,
} from '../../domain/public/invitees.ts'
import { now, pragueDate, untilDay } from '../../domain/time.ts'
import { meetingStatusFor, overviewFor, readBallot, slotsWithoutVote } from '../../domain/votes.ts'
import type { Invitation, NoticeMeeting, SendNotice } from '../../mail/send-notice.server.ts'
import { guestLink, meetingLink } from '../../meetings/links.ts'
import { requireUser, type SignedInUser } from '../../middleware/auth.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import { flashToast, takeToast } from '../../ui/toast.server.ts'
import { MeetingPage, type OwnBallot } from './meeting-page.tsx'
import { type FormCallout, emptyMeetingForm, NewMeetingPage } from './new-meeting-page.tsx'
import { NotInvitedPage } from './not-invited-page.tsx'

export type MeetingsDependencies = {
  directory: Directory
  /** Without the `@`. */
  domain: string
  invitableGroups: InvitableGroupStore
  meetings: MeetingStore
  notices: NoticeStore
  /** Where the app is reached, which every link in an e-mail starts with. */
  origin: string
  reportError: ReportError
  sendNotice: SendNotice
  users: UserStore
}

/* The words of `12a`, and where the canvas draws none, the copywriter's (thread `pstomi96`). */
export const MEETING_CAP_MESSAGE = tied`Další schůzku můžete založit zítra. Dnes jste už založili 10 schůzek.`

/** `1 pozvánku`, `3 pozvánky`, `14 pozvánek`, `22 pozvánek`: a count of invitations as an object. */
function invitationsCount(count: number): string {
  if (count === 1) return '1 pozvánku'
  return `${count} ${count >= 2 && count <= 4 ? 'pozvánky' : 'pozvánek'}`
}

export function noticeCapMessage(remaining: number): string {
  return remaining === 0
    ? tied`Schůzku založte zítra. Dnes už za vás aplikace odeslala 300 e-mailů.`
    : tied`Pozvěte méně lidí nebo schůzku založte zítra. Dnes můžete poslat ještě ${invitationsCount(remaining)}.`
}

export const GROUPS_UNAVAILABLE_MESSAGE = tied`Zkuste schůzku založit později nebo místo skupiny zadejte e-mailové adresy jednotlivých lidí. Adresář spolku teď není dostupný.`

export function groupRefusedMessage(email: string): string {
  return tied`Odeberte z pozvaných skupinu „${email}“. Tuto skupinu nelze pozvat.`
}

/** `Pozvánky odešly 8 lidem.`: the invitations that left, the organiser's own never among them. */
export function sentMessage(sent: number): string {
  return sent === 1 ? 'Pozvánka odešla jednomu člověku.' : `Pozvánky odešly ${sent} lidem.`
}

/**
 * Some invitations did not leave: the meeting stands, and the toast says first what failed, so a
 * reader who stops after one sentence knows why it is red.
 */
export function partlySentMessage(sent: number, failed: number): string {
  if (sent === 0) return 'Schůzka je založená. Žádnou pozvánku se nepodařilo odeslat.'
  return `${invitationsCount(failed)} se nepodařilo odeslat. ${sentMessage(sent)}`
}

/** The toast after the first vote is sent (`13d`). */
export function votedMessage(deadline: Temporal.PlainDate): string {
  return tied`Hlas je odeslaný. Změnit ho můžete do ${untilDay(deadline)}.`
}

/** The toast after a sent vote is changed, as _Uložit změnu_ said (copy `jsp4qdwn`). */
export function changedMessage(deadline: Temporal.PlainDate): string {
  return tied`Změna je uložená. Hlas můžete změnit do ${untilDay(deadline)}.`
}

/** The form's own key, which a second send of the same form is told by. */
function newSubmissionKey(): string {
  return randomBytes(16).toString('base64url')
}

function isSubmissionKey(value: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(value)
}

function json(body: SuggestionsAnswer | MembersAnswer, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' },
    status,
  })
}

/**
 * Lets only a member of an organiser group through (`12a`): anybody not signed in goes to the
 * sign-in page, anybody else on the domain gets a bare 403.
 */
export function requireOrganiser() {
  let signedIn = requireUser()
  let middleware: typeof signedIn = (context, next) =>
    signedIn(context, async () => {
      if (await canOrganise(context)) return next()
      return new Response('Forbidden', { status: 403 })
    })
  return middleware
}

/* What the page's helpers read of an action's context, loose as Settings' is. */
type PageContext = { get(key: unknown): unknown; render: AppContext['render'] }

/**
 * _Nová schůzka_ (`12a`–`12c`), its directory, its save, and the meeting's page (`/m/{key}`) as
 * far as voting needs it, with `10c` for a domain user who is not invited.
 */
export default function createMeetingsController({
  directory,
  domain,
  invitableGroups,
  meetings,
  notices,
  origin,
  reportError,
  sendNotice,
  users,
}: MeetingsDependencies) {
  function organiserOf(user: SignedInUser): InvitedPerson {
    return { email: user.email, name: user.displayName }
  }

  /**
   * The chips a refused form comes back with: people by the names the directory gives, groups
   * with their members where the save already listed them.
   */
  async function choicesOf(
    values: MeetingFormValues,
    members: Map<string, { members: InvitedPerson[]; name: string | null }>,
  ): Promise<InviteeChoice[]> {
    let people = [...new Set(values.invitees.map(normalizeAddress))].filter(isAddressShaped)
    let names =
      (await directory.lookup(people.filter((email) => isOnDomainOf(email, domain)))) ?? new Map()
    let groups = [...new Set(values.groups.map(normalizeAddress))].filter(isAddressShaped)
    /* A refused form keeps its groups' counts: those on the allow-list are listed again, as the
       directory endpoint lists them, and the rest stay without one. */
    let allowed = await invitableGroups.emails()
    let groupChoices: InviteeChoice[] = []
    for (let email of groups) {
      let known = members.get(email)
      if (known === undefined && allowed.has(email)) {
        let answer = await directory.members(email)
        if (answer.status === 'ok') {
          known = {
            members: answer.members.map((member) => ({
              email: normalizeAddress(member.email),
              name: member.name,
            })),
            name: answer.name,
          }
        }
      }
      groupChoices.push({
        email,
        kind: 'group',
        members: known?.members ?? null,
        name: known?.name ?? null,
      })
    }
    return [
      ...people.map((email): InviteeChoice => ({
        email,
        kind: 'person',
        name: names.get(email) ?? null,
      })),
      ...groupChoices,
    ]
  }

  async function renderForm(
    context: PageContext,
    user: SignedInUser,
    state: {
      errors?: MeetingFormErrors
      formCallout?: FormCallout
      members?: Map<string, { members: InvitedPerson[]; name: string | null }>
      values: MeetingFormValues
    },
    init?: ResponseInit,
  ): Promise<Response> {
    let values = state.values
    /* What was typed and not yet a chip stays typed, the addresses the form read included. */
    return context.render(
      <NewMeetingPage
        choices={await choicesOf(values, state.members ?? new Map())}
        domain={domain}
        errors={state.errors ?? {}}
        formCallout={state.formCallout}
        minDay={pragueDate(now()).toString()}
        organiser={organiserOf(user)}
        toast={takeToast(context)}
        user={user}
        values={values}
      />,
      init,
    )
  }

  /** Sends the invitations one by one and records each answer; never throws. */
  async function sendInvitations(
    key: string,
    organiser: { email: string; name: string },
    meeting: NoticeMeeting,
    invitations: {
      email: string
      inviteeId: number
      isGuest: boolean
      noticeId: number
      token: string | null
    }[],
  ): Promise<{ failed: number; sent: number }> {
    let sent = 0
    let failed = 0
    for (let invitation of invitations) {
      let notice: Invitation = {
        idempotencyKey: `${key}:invitation:${invitation.inviteeId}`,
        isGuest: invitation.isGuest,
        kind: 'invitation',
        link:
          invitation.token === null
            ? meetingLink(origin, key)
            : guestLink(origin, key, invitation.token),
        meeting,
        organiser,
        to: invitation.email,
      }
      let result = await sendNotice(notice)
      await notices.mark(invitation.noticeId, result.ok ? 'sent' : 'failed')
      if (result.ok) {
        sent += 1
      } else {
        failed += 1
        /* The meeting and the failure only: never an address or a link. */
        reportError(new Error(`Invitation of meeting ${key} not sent: ${result.reason}`), 'mail')
      }
    }
    return { failed, sent }
  }

  /**
   * The meeting at the address and the viewer's place in it: 404 for none, `10c` with 403 for a
   * domain user who is not invited.
   */
  async function meetingFor(
    context: PageContext,
    user: SignedInUser,
    key: string,
  ): Promise<{ invitee: MeetingInvitee; meeting: Meeting; organiserName: string } | Response> {
    let meeting = /^[A-Za-z0-9_-]{1,64}$/.test(key) ? await meetings.find(key) : null
    if (meeting === null) return new Response('Not Found', { status: 404 })

    let organiserRow = meeting.invitees.find((invitee) => invitee.email === meeting.organiser)
    let organiserName =
      (await users.find(meeting.organiser))?.displayName ?? organiserRow?.name ?? meeting.organiser

    let invitee = meeting.invitees.find((each) => each.email === user.email)
    if (invitee === undefined) {
      return context.render(
        <NotInvitedPage account={user.email} organiserName={organiserName} title={meeting.title} />,
        { status: 403 },
      )
    }
    return { invitee, meeting, organiserName }
  }

  /** The meeting's page, with the viewer's vote as sent or as a refused form brought it back. */
  function renderMeeting(
    context: PageContext,
    user: SignedInUser,
    found: { invitee: MeetingInvitee; meeting: Meeting; organiserName: string },
    refused?: { choices: Map<number, VoteValue>; missing: Set<number> },
    init?: ResponseInit,
  ): Response {
    let { invitee, meeting, organiserName } = found
    let sent = new Map(
      meeting.votes
        .filter((vote) => vote.inviteeId === invitee.id)
        .map((vote) => [vote.slotId, vote.value]),
    )
    let ballot: OwnBallot = {
      choices: refused?.choices ?? sent,
      missing: refused?.missing ?? new Set(),
      votedAt: invitee.votedAt,
      withoutVote: new Set(slotsWithoutVote(meeting, invitee)),
    }
    return context.render(
      <MeetingPage
        ballot={ballot}
        meeting={meeting}
        organiserName={organiserName}
        overview={overviewFor(meeting, user.email, organiserName)}
        status={meetingStatusFor(meeting, user.email)}
        toast={takeToast(context)}
        user={user}
      />,
      init,
    )
  }

  return createController(routes.meetings, {
    actions: {
      new: {
        middleware: [requireOrganiser()],
        async handler(context) {
          let user = context.auth.identity
          return renderForm(context, user, { values: emptyMeetingForm(newSubmissionKey()) })
        },
      },

      directory: {
        middleware: [requireOrganiser()],
        async handler(context) {
          let params = context.url.searchParams
          let allowed = await invitableGroups.emails()
          let organiser = context.auth.identity.email

          let group = params.get('group')
          if (group !== null) {
            let email = normalizeAddress(group)
            if (!allowed.has(email)) return json({ status: 'unknown-group' })
            let answer = await directory.members(email)
            if (answer.status !== 'ok') return json({ status: answer.status })
            return json({
              members: answer.members.map((member) => ({
                email: normalizeAddress(member.email),
                name: member.name,
              })),
              name: answer.name,
              status: 'ok',
            })
          }

          let query = (params.get('q') ?? '').trim()
          if (query.length < MIN_QUERY) return json({ groups: [], people: [], status: 'ok' })
          let answer = await directory.search(query)
          if (answer.status !== 'ok') return json({ status: 'unavailable' })
          return json({
            groups: answer.groups.filter((found) => allowed.has(normalizeAddress(found.email))),
            people: answer.people
              .filter((person) => normalizeAddress(person.email) !== organiser)
              .slice(0, MAX_SUGGESTED_PEOPLE),
            status: 'ok',
          })
        },
      },

      create: {
        middleware: [requireOrganiser()],
        async handler(context) {
          let user = context.auth.identity
          let at = now()
          let data = context.get(FormData)
          let check = checkMeetingForm(data, user.email, at)
          let values = check.values
          if (!isSubmissionKey(values.submission)) values.submission = newSubmissionKey()
          /* The addresses the box read become chips; what it held is spent. */
          let typed = typedAddresses(values.invitedTyped)
          if (typed.every(isAddressShaped)) {
            values.invitees = [...values.invitees, ...typed].filter((email) => email !== user.email)
            values.invitedTyped = ''
          }

          let refuse = (state: Omit<Parameters<typeof renderForm>[2], 'values'>, status = 400) =>
            renderForm(context, user, { ...state, values }, { status })

          if (!check.ok) return refuse({ errors: check.errors })
          let draft = check.draft

          /* A group's address typed or pasted as a person is still a group: an address on the
             domain the directory names as nobody is asked for as a group, and one it lists goes
             with the groups, to the allow-list and the expansion. While the directory does not
             answer, typed addresses are saved as they are. */
          let people = draft.people
          let groups = draft.groups
          let domainPeople = people.filter((email) => isOnDomainOf(email, domain))
          let known = domainPeople.length === 0 ? null : await directory.lookup(domainPeople)
          if (known !== null) {
            for (let email of domainPeople) {
              if (known.has(email) || email === user.email) continue
              let answer = await directory.members(email)
              if (answer.status !== 'ok') continue
              people = people.filter((person) => person !== email)
              if (!groups.includes(email)) groups = [...groups, email]
              /* A refused form draws it back as the group it is, counted. */
              values.invitees = values.invitees.filter((value) => normalizeAddress(value) !== email)
              if (!values.groups.some((value) => normalizeAddress(value) === email)) {
                values.groups = [...values.groups, email]
              }
            }
          }

          /* The groups: only the allow-list's, each expanded once, now. */
          let allowed = await invitableGroups.emails()
          let members = new Map<string, { members: InvitedPerson[]; name: string | null }>()
          for (let group of groups) {
            if (!allowed.has(group)) {
              return refuse({ errors: { invitees: groupRefusedMessage(group) }, members })
            }
            let answer = await directory.members(group)
            if (answer.status === 'unknown-group') {
              return refuse({ errors: { invitees: groupRefusedMessage(group) }, members })
            }
            if (answer.status === 'unavailable') {
              return refuse({
                formCallout: { message: GROUPS_UNAVAILABLE_MESSAGE },
                members,
              })
            }
            members.set(group, { members: answer.members, name: answer.name })
          }

          let organiser = organiserOf(user)
          let choices: InviteeChoice[] = [
            ...people.map((email): InviteeChoice => ({ email, kind: 'person', name: null })),
            ...groups.map((email): InviteeChoice => ({
              email,
              kind: 'group',
              members: members.get(email)?.members ?? [],
              name: members.get(email)?.name ?? null,
            })),
          ]
          let everyone = everyoneInvited(organiser, choices)
          /* A group of nobody but the organiser invites nobody (`12a`, _Nikdo pozvaný_). */
          if (everyone.length === 1) {
            return refuse({ errors: { invitees: MESSAGES.noInvitee }, members })
          }
          if (everyone.length > MAX_INVITEES) {
            return refuse({ errors: { invitees: MESSAGES.tooManyInvitees }, members })
          }

          /* A domain name from the directory; a guest stays nameless until they give one. */
          let onDomain = everyone
            .map((person) => person.email)
            .filter((email) => isOnDomainOf(email, domain))
          let names = (await directory.lookup(onDomain)) ?? new Map<string, string>()
          let invitees: NewInvitee[] = everyone.map((person) => {
            let isDomain = isOnDomainOf(person.email, domain)
            return {
              email: person.email,
              kind: isDomain ? 'domain' : 'guest',
              name: isDomain
                ? person.email === user.email
                  ? user.displayName
                  : (names.get(person.email) ?? person.name)
                : null,
              viaGroup: person.viaGroup,
            }
          })

          let result = await meetings.create({
            areVotesVisible: draft.areVotesVisible,
            at,
            deadline: draft.deadline,
            description: draft.description,
            durationMinutes: draft.durationMinutes,
            hasMeet: draft.hasMeet,
            invitees,
            organiser: user.email,
            place: draft.place,
            slots: draft.slots,
            submissionKey: values.submission,
            title: draft.title,
          })

          if (result.status === 'meeting-cap') {
            return refuse({ formCallout: { message: MEETING_CAP_MESSAGE }, members }, 429)
          }
          if (result.status === 'notice-cap') {
            return refuse(
              { formCallout: { message: noticeCapMessage(result.remaining) }, members },
              429,
            )
          }
          if (result.status === 'existing') {
            return redirect(routes.meetings.show.href({ key: result.key }), 303)
          }

          let { failed, sent } = await sendInvitations(
            result.key,
            { email: user.email, name: user.displayName },
            {
              deadline: draft.deadline.toString(),
              description: draft.description,
              durationMinutes: draft.durationMinutes,
              hasMeet: draft.hasMeet,
              key: result.key,
              place: draft.place,
              slots: draft.slots.map((start) => start.toString({ smallestUnit: 'minute' })),
              timeZone: 'Europe/Prague',
              title: draft.title,
            },
            result.invitations,
          )
          flashToast(
            context,
            failed === 0
              ? { message: sentMessage(sent), tone: 'neutral' }
              : { message: partlySentMessage(sent, failed), tone: 'error' },
          )
          return redirect(routes.meetings.show.href({ key: result.key }), 303)
        },
      },

      show: {
        middleware: [requireUser()],
        async handler(context) {
          let user = context.auth.identity
          let found = await meetingFor(context, user, context.params.key)
          if (found instanceof Response) return found
          return renderMeeting(context, user, found)
        },
      },

      vote: {
        middleware: [requireUser()],
        async handler(context) {
          let user = context.auth.identity
          let found = await meetingFor(context, user, context.params.key)
          if (found instanceof Response) return found
          let { invitee, meeting } = found

          let ballot = readBallot(
            context.get(FormData),
            meeting.slots.map((slot) => slot.id),
          )
          if (!ballot.ok) {
            return renderMeeting(context, user, found, ballot, { status: 400 })
          }

          let result = await meetings.vote({
            at: now(),
            choices: ballot.choices,
            inviteeId: invitee.id,
            key: meeting.key,
          })
          if (result === 'not-voting')
            return renderMeeting(context, user, found, undefined, { status: 409 })
          if (result === 'unknown-invitee' || result === 'unknown-slot') {
            /* The dates or the invitees changed while the page stood: drawn again as they are
               now, or refused if the voter is no longer invited. */
            let current = await meetingFor(context, user, meeting.key)
            if (current instanceof Response) return current
            return renderMeeting(context, user, current, undefined, { status: 409 })
          }

          let message =
            invitee.votedAt === null
              ? votedMessage(meeting.deadline)
              : changedMessage(meeting.deadline)
          flashToast(context, { message, tone: 'neutral' })
          return redirect(routes.meetings.show.href({ key: meeting.key }), 303)
        },
      },
    },
  })
}
