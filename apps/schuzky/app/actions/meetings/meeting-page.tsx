import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ActionMenu, type ActionMenuItem } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { DetailHeader } from '@vednemesicnik/ui/public/detail-header/component.tsx'
import { DetailHeaderAbout } from '@vednemesicnik/ui/public/detail-header-about/component.tsx'
import { DetailHeaderActions } from '@vednemesicnik/ui/public/detail-header-actions/component.tsx'
import { DetailHeaderFacts } from '@vednemesicnik/ui/public/detail-header-facts/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionActions } from '@vednemesicnik/ui/public/detail-section-actions/component.tsx'
import { DetailSectionHead } from '@vednemesicnik/ui/public/detail-section-head/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FormStampFields } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'
import { HeadingCount } from '@vednemesicnik/ui/public/heading-count/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Availability } from '../../calendar/free-busy.server.ts'
import type { CancelAttempt } from '../../data/event-delete.server.ts'
import type { Meeting, VoteValue } from '../../data/meetings.server.ts'
import { dateHad } from '../../domain/cancellation.ts'
import { choicesByCalendar } from '../../domain/estimate.ts'
import { isArchived } from '../../domain/meeting-state.ts'
import { ARCHIVE_TITLE } from '../../domain/overview.ts'
import {
  atTime,
  calendarDate,
  longDay,
  pragueInstant,
  sharedZoneName,
  timeRange,
  zoneName,
} from '../../domain/time.ts'
import {
  choiceName,
  czechList,
  isTieBroken,
  MISSING_CHOICE_MESSAGE,
  type MeetingStatus,
  type Overview,
  ownVoteParts,
  withoutVote,
} from '../../domain/votes.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { GuestLayout } from '../../ui/guest-layout/component.tsx'
import { Layout } from '../../ui/layout/component.tsx'
import { VoteOverview } from '../../ui/vote-overview/component.tsx'
import { VoteDates } from '../../ui/vote-dates/component.tsx'
import { VoteRow } from '../../ui/vote-row/component.tsx'
import { Document } from '../document.tsx'
import { AccountPrompt, type AccountPromptProps } from './account-prompt.tsx'
import { CancelAttemptCallout } from './cancel-attempt-callout.tsx'
import { CancelDialog, type CancelQuestion } from './cancel-dialog.tsx'
import { CANCEL_TEXT, cancelledDateText } from './cancel-text.ts'
import { ChangeDateDialog, type ChangeDateQuestion } from './change-date-dialog.tsx'
import { CHANGE_DATE_TEXT } from './change-date-text.ts'
import { CONFIRMED_TEXT } from './confirmed-text.ts'
import { ConfirmDialog, type ConfirmQuestion } from './confirm-dialog.tsx'
import { datedWindow, dateWindow } from './date-window.ts'
import { ESTIMATE_TEXT } from './estimate-text.ts'
import { ExtendDialog, type ExtendQuestion } from './extend-dialog.tsx'
import { NoCalendarDialog, type NoCalendarQuestion } from './no-calendar-dialog.tsx'
import { OpenLinkBlock } from './open-link-block.tsx'
import { OpenLinkDialog, type OpenLinkQuestion } from './open-link-dialog.tsx'
import { RemoveInviteeDialog, type RemoveInviteeQuestion } from './remove-invitee-dialog.tsx'
import { FillByCalendar } from './public/fill-by-calendar.tsx'
import { SelectOnLoad } from './public/select-on-load.tsx'
import { UNREACHED_TEXT, type UnreachedAbout } from './unreached-text.ts'
import { isVoteFormShown } from './vote-form-shown.ts'

/** The viewer's own vote as the page draws it. */
export type OwnBallot = {
  /** The viewer's invitee row, for the folded line; `null` for a visitor of the open link. */
  inviteeId: string | null
  /**
   * What the voter's own calendar says of each date ahead; empty when it knows none of them, and for
   * a guest and a visitor.
   */
  calendar: ReadonlyMap<string, Availability>
  /** The choices drawn as made: the vote sent, or what a refused form came back with. */
  choices: ReadonlyMap<string, VoteValue>
  /** The dates a refused vote left without a choice. */
  missing: ReadonlySet<string>
  /** When the vote was last sent; `null` before the first. */
  votedAt: Temporal.Instant | null
  /** The dates added since the vote was sent (`13f`). */
  withoutVote: ReadonlySet<string>
}

/** What a visitor sent through the open link's form (`17c`), as the form draws it again. */
export type VisitorForm = {
  /** Without the `@`, for the line that offers the Google sign-in. */
  domain: string
  /** The form's signed stamp (`FormStampFields`). */
  drawnAt: string
  email: string
  emailError?: string
  /** After _Zadat jinou adresu_ (`17e`): the address focused, all of it selected. */
  isEditingEmail?: boolean
  /** The open link's key, which the form is sent to. */
  linkKey: string
  name: string
  nameError?: string
  /** Why the send was refused, over the form: a limit, or `17g`'s sentence. */
  refusal?: string
}

/**
 * Who looks: a signed-in user on the domain, a guest by the meeting cookie (`13b`), or a visitor
 * through the open link, who is nobody yet (`17c`).
 */
export type Viewer =
  | { kind: 'domain'; user: SignedInUser }
  | ({ kind: 'visitor' } & VisitorForm)
  | {
      email: string
      kind: 'guest'
      /** The name as the field draws it: kept, or as a refused vote brought it back. */
      name: string
      /** Why the name was refused. */
      nameError?: string
    }

/** What only the meeting's organiser gets on its page (`14a`, `17b`). */
export type OrganiserParts = {
  /** ⋯ _Zrušit schůzku…_: until the meeting is cancelled or its event ends (`14q`). */
  canCancel: boolean
  /** The last attempt to cancel the confirmed meeting, which did not end it (`14s`). */
  cancelAttempt: (CancelAttempt & { isCalendarAnswering: boolean }) | null
  /** ⋯ _Změnit termín…_: once confirmed, while another proposed date is ahead (`14e`). */
  canChangeDate: boolean
  /** ⋯ _Upravit schůzku_: while voting (`14a`). */
  canEdit: boolean
  /** ⋯ _Upravit schůzku_: once confirmed, until the event ends (`14e`). */
  canEditDetails: boolean
  /** ⋯ _Prodloužit hlasování…_: while the meeting waits for its date and a day is left (`14b`). */
  canExtend: boolean
  /** ⋯ _Pozvat další_: while voting, for somebody who may still create meetings (`14a`). */
  canInvite: boolean
  /** ⋯ _Zapnout otevřený odkaz…_: while voting and while the link is off (`14a`). */
  canTurnOnLink: boolean
  /** The vote form in place of the folded line: at `/m/{key}/vote`, or after a refused send. */
  isVoteFormOpen: boolean
  /** The link that holds, for `17b`'s block; `null` while it is off. */
  openLink: {
    createdAt: Temporal.Instant
    /** Just created, turned on or issued (`17b`). */
    isFresh: boolean
    joined: number
    url: string
  } | null
  /** A dialog over the page, at its own address: the open link's (`17a`, `17b`), `17h`'s. */
  question?: MeetingQuestion
  /** What stands in place of _Připomenout_ while it cannot go (`14j`); `null` for the button. */
  reminderRefusal: string | null
  /** Whom an e-mail did not reach, right after what sent it (`14o`, `14t`); `null` for nobody. */
  unreached: { about: UnreachedAbout; addresses: string[] } | null
}

/** The organiser's questions over the meeting's page. */
export type MeetingQuestion =
  | CancelQuestion
  | ChangeDateQuestion
  | ConfirmQuestion
  | NoCalendarQuestion
  | ExtendQuestion
  | OpenLinkQuestion
  | RemoveInviteeQuestion

export type MeetingPageProps = {
  /** The nudge to ask for an account or the state of the request (`13b`), where there is either. */
  accountPrompt?: Omit<AccountPromptProps, 'meetingKey'>
  /** The moment the page is drawn for: which dates have begun, whether the event is over. */
  at: Temporal.Instant
  ballot: OwnBallot
  meeting: Meeting
  /** The organiser's name, or their address while none is known. */
  organiserName: string
  /** The organiser's own parts, for the organiser alone. */
  organiserParts?: OrganiserParts
  overview: Overview
  status: MeetingStatus
  toast?: PageToast
  viewer: Viewer
}

/** `1,5 hodiny`, `2 hodiny`, `45 minut`: a meeting's length in words (`13a`). */
export function durationText(minutes: number): string {
  /* Under an hour, or off the half hour, in minutes: at least 15, so the plural is always _minut_. */
  if (minutes < 60 || minutes % 30 !== 0) return `${minutes} minut`
  let hours = minutes / 60
  let shown = String(hours).replace('.', ',')
  if (hours === 1) return '1 hodina'
  if (!Number.isInteger(hours) || hours <= 4) return `${shown} hodiny`
  return `${shown} hodin`
}

/** Where the meeting takes place: the place, Google Meet, or both (`13a`). */
function placeText(place: string, hasMeet: boolean): string | null {
  if (place !== '' && hasMeet) return `${place} a Google Meet`
  if (hasMeet) return 'Google Meet'
  return place === '' ? null : place
}

/** `1 pozvaný`, `3 pozvaní`, `9 pozvaných` (`14e`). */
function invitedText(count: number): string {
  if (count === 1) return '1 pozvaný'
  return `${count} ${count >= 2 && count <= 4 ? 'pozvaní' : 'pozvaných'}`
}

/* Every block at the editor's width at the page's left edge, but the overview of votes, which is
   as wide as its dates (`31a`); its section's own heading and sentences keep the editor's width. */
const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  '& > :not([data-overview-section]), & > [data-overview-section] > :not([role="region"])': {
    maxInlineSize: 'var(--editor-main-width)',
  },
})

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '12px' })

const linesStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const dateLinesStyle = css({ display: 'flex', flexDirection: 'column', gap: '4px' })

/* The confirmed date under the title, the largest line after it (`14e`). */
const dateStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-xl)',
  fontWeight: 'var(--font-weight-semibold)',
  lineHeight: 1.3,
  margin: 0,
})

/* The date a cancelled meeting had, in the quiet ink, so nobody takes it for one that holds (`14v`). */
const formerDateStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  lineHeight: 1.5,
  margin: 0,
})

/* `14e`'s links into the calendar and to Meet, side by side, wrapping on a phone. */
const linksStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '8px' })

/* A sentence's own line inside a block of them, as the date of a deleted event (`14b`, `13g`). */
const lineStyle = css({ display: 'block' })

/* `14o`: every address in one value to copy, and that it is here only now. */
const addressesStyle = css({ display: 'block', marginTop: '8px' })

const onceStyle = css({ display: 'block', fontSize: 'var(--font-size-sm)', marginTop: '8px' })

/* Plain text as typed: its line breaks kept, nothing turned into a link (`security.md`). */
const descriptionStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  lineHeight: 1.55,
  margin: 0,
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-line',
})

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/* The guest's name above the dates, as wide as a name needs (`13b`); a visitor's address under
   it, as wide (`17c`). */
const nameStyle = css({ maxInlineSize: '360px' })

/* The open link's sentences: the Google sign-in for members over the fields, the personal data
   over the button (`17c`). */
const visitorTextStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: 0,
})

/* The submit beside its line, and on a phone the width of the page above it (`13c`). */
const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  [PHONE]: { alignItems: 'stretch', flexDirection: 'column' },
})

const metaStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  lineHeight: 1.5,
  margin: 0,
})

/* A line of facts under the date, drawn as the header's own facts (`14e`). */
const dateFactsStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
  overflowWrap: 'anywhere',
  textWrap: 'pretty',
})

/* `13e`'s two sentences where the overview would stand: a fact about the meeting, no callout. */
const hiddenStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  lineHeight: 1.55,
  margin: 0,
})

/** `18:00–19:30`, with its own zone when the dates share none (`13k`). */
function voteTime(
  start: Temporal.PlainDateTime,
  minutes: number,
  sharedZone: string | null,
): string {
  let time = timeRange(start, minutes)
  return sharedZone === null ? `${time}${NBSP}${zoneName(start)}` : time
}

/**
 * Beside the votes' title: `hlasovalo 5 z 9`, and for the organiser of hidden votes who sees them
 * alone (`14a`). A meeting cancelled after its date was confirmed has no count (`14v`).
 */
function votesNote(
  overview: Extract<Overview, { kind: 'table' }>,
  hadDate: boolean,
): string | null {
  let parts = [
    hadDate ? null : tied`hlasovalo ${overview.voted} z ${overview.invited}`,
    overview.isOnlyOrganiserSees ? 'hlasy ostatních vidíte jen vy' : null,
  ].filter((part) => part !== null)
  return parts.length === 0 ? null : parts.join(' · ')
}

/* The folded _Váš hlas_ line (`14a`, `13g`): it breaks only between dates, each date with its
   choice; a date added since the vote in the attention ink while voting runs (`13f`). */
const voteLineStyle = css({
  color: 'var(--text-primary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  lineHeight: 1.55,
  margin: 0,
})

const votePartStyle = css({ whiteSpace: 'nowrap' })

const waitingPartStyle = css({ color: 'var(--state-attention-text)' })

/* A date still without a vote once voting has ended, greyed: nobody can add it now (`13g`). */
const endedPartStyle = css({ color: 'var(--text-secondary)' })

/* _Bez hlasu_ and its button or sentence under the organiser's overview (`14a`, `14j`). */
const withoutRowStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 16px',
})

/** `Jakub Novák a Tomáš Dvořák (s účtem), Ondřej Černý (bez účtu)` (`14a`). */
function withoutVoteText(waiting: { domain: string[]; guests: string[] }): string {
  let parts: string[] = []
  if (waiting.domain.length > 0) parts.push(`${czechList(waiting.domain)} (s účtem)`)
  if (waiting.guests.length > 0) parts.push(`${czechList(waiting.guests)} (bez účtu)`)
  return parts.join(', ')
}

/** The folded own vote (`14a`, `14b`, `13g`), with the organiser's link while voting runs. */
function ownVoteLine(
  meeting: Meeting,
  inviteeId: string,
  hasVoted: boolean,
  link: RemixNode,
): RemixNode {
  let isVoting = meeting.state === 'voting'
  if (!hasVoted) {
    return (
      <p mix={voteLineStyle}>
        {isVoting ? 'Váš hlas: zatím neodeslán' : 'Váš hlas: neodeslán'}
        {link === null ? null : <> {link}</>}
      </p>
    )
  }
  let parts = ownVoteParts(meeting, inviteeId)
  return (
    <p mix={voteLineStyle}>
      {'Váš hlas: '}
      {parts.map((part, index) => (
        <>
          {index === 0 ? null : ' · '}
          <span
            mix={[
              votePartStyle,
              part.isWithoutVote ? (isVoting ? waitingPartStyle : endedPartStyle) : null,
            ]}
          >
            {`${part.day} ${part.choice}`}
          </span>
        </>
      ))}
      {link === null ? null : <> {link}</>}
    </p>
  )
}

/** The line beside the submit: when the vote can still change, or when it was sent. */
function metaText(ballot: OwnBallot, viewer: Viewer): string {
  if (viewer.kind === 'visitor') return tied`Hlas se zaznamená, až otevřete odkaz z e-mailu.`
  if (ballot.votedAt !== null) {
    return `Odesláno ${calendarDate(ballot.votedAt)} ${atTime(ballot.votedAt)}.`
  }
  return viewer.kind === 'guest'
    ? tied`Hlas můžete až do konce hlasování změnit přes platný osobní odkaz.`
    : tied`Hlas můžete změnit až do konce hlasování.`
}

/* The open link's words (`17c`; copy threads `uc6129by`, `1qcgkaur`, `wox30jfo`). */
export const VISITOR_TEXT = {
  emailHint: tied`Na tuto adresu se odešle odkaz k potvrzení hlasu.`,
  hidden: tied`Váš hlas uvidí jen organizátor schůzky.`,
  nameHidden: tied`Vaše jméno uvidí jen organizátor schůzky.`,
  nameVisible: tied`Pod tímto jménem vás uvidí každý, kdo má otevřený odkaz.`,
  privacy: (domain: string) =>
    tied`Do potvrzení termínu uvidí váš e-mail jen organizátor schůzky. Po potvrzení termínu ho v kalendáři uvidí všichni s účtem @${domain}, ostatní hosté ne. Na tuto adresu se posílají jen zprávy k této schůzce včetně odkazu k potvrzení hlasu. Bez potvrzení se údaje z formuláře smažou nejdřív týden po odeslání formuláře. Zpravidla až po skončení hlasování, když už ho nepůjde prodloužit. V aplikaci se potvrzený hlas smaže rok po skončení nebo zrušení schůzky, jméno a e-mail s poslední schůzkou, na které jste mezi pozvanými. Pokud použijete adresu @${domain}, zůstane u proběhlé schůzky v kalendáři spolku i potom.`,
  submit: 'Poslat odkaz k potvrzení',
}

/** `17c`'s fields over the dates: the way to sign in, the legend, the name and the address. */
function visitorFields(meeting: Meeting, visitor: Extract<Viewer, { kind: 'visitor' }>): RemixNode {
  let back = routes.meetings.sharedForm.href({ key: meeting.key, token: visitor.linkKey })
  let start = `${routes.google.start.href()}?${new URLSearchParams({ redirectTo: back })}`
  return (
    <>
      <p mix={visitorTextStyle}>
        {tied`Máte účet @${visitor.domain}?`}{' '}
        <Link data-rmx-document href={start}>
          Přihlaste se přes Google
        </Link>{' '}
        {tied`a můžete rovnou hlasovat.`}
      </p>
      <RequiredLegend />
      {visitor.refusal === undefined ? null : <Callout tone="error">{visitor.refusal}</Callout>}
      <Field
        error={visitor.nameError}
        hint={meeting.areVotesVisible ? VISITOR_TEXT.nameVisible : VISITOR_TEXT.nameHidden}
        id="name"
        isRequired
        mix={nameStyle}
      >
        <FieldLabel>Vaše jméno</FieldLabel>
        <FieldInput
          autocomplete="name"
          autofocus={visitor.nameError !== undefined || undefined}
          name="name"
          value={visitor.name}
        />
      </Field>
      <Field
        error={visitor.emailError}
        hint={VISITOR_TEXT.emailHint}
        id="email"
        isRequired
        mix={nameStyle}
      >
        <FieldLabel>E-mail</FieldLabel>
        <FieldInput
          autocomplete="email"
          autofocus={
            (visitor.nameError === undefined &&
              (visitor.emailError !== undefined || visitor.isEditingEmail === true)) ||
            undefined
          }
          name="email"
          spellcheck="false"
          type="email"
          value={visitor.email}
        />
      </Field>
      {visitor.isEditingEmail === true ? <SelectOnLoad targetId="email" /> : null}
      <input name="intent" type="hidden" value="send" />
      <FormStampFields drawnAt={visitor.drawnAt} />
    </>
  )
}

/** The organiser's dialog over the page, at its own address. */
function questionDialog(meetingKey: string, question: MeetingQuestion | undefined): RemixNode {
  if (question === undefined) return null
  switch (question.kind) {
    case 'cancel':
      return <CancelDialog meetingKey={meetingKey} question={question} />
    case 'change-date':
      return <ChangeDateDialog meetingKey={meetingKey} question={question} />
    case 'confirm':
      return <ConfirmDialog meetingKey={meetingKey} question={question} />
    case 'no-calendar':
      return <NoCalendarDialog meetingKey={meetingKey} />
    case 'extend':
      return <ExtendDialog meetingKey={meetingKey} question={question} />
    case 'remove':
      return <RemoveInviteeDialog meetingKey={meetingKey} question={question} />
    default:
      return <OpenLinkDialog meetingKey={meetingKey} question={question} />
  }
}

/**
 * A meeting's page for its invitees (`13a`): its title and what it is for the viewer, who organises
 * it, where, how long, what it is about, the viewer's vote (`13d`, `13f`) and the others' votes
 * below it, or `13e`'s sentences where the organiser hid them. A guest's (`13b`) stands without the
 * panel under the brand row, and asks their name with the vote. A cancelled meeting (`14v`) says so
 * where its date would stand, names the date it had, and asks nobody for anything.
 */
export function MeetingPage(handle: Handle<MeetingPageProps>) {
  return () => {
    let {
      accountPrompt,
      at,
      ballot,
      meeting,
      organiserName,
      organiserParts,
      overview,
      status,
      toast,
      viewer,
    } = handle.props
    let where = placeText(meeting.place, meeting.hasMeet)
    let event = meeting.state === 'confirmed' ? meeting.confirmedEvent : null
    let deleted = meeting.state === 'pick' ? meeting.deletedEvent : null
    let isCancelled = meeting.state === 'cancelled'
    let formerDate = isCancelled ? dateHad(meeting) : null
    let votesHeading = overview.kind === 'table' ? votesNote(overview, formerDate !== null) : null
    let hasDateAhead = meeting.slots.some(
      (slot) => Temporal.Instant.compare(pragueInstant(slot.startsAt), at) > 0,
    )
    let isEventOver =
      event !== null && Temporal.Instant.compare(pragueInstant(event.endsAt), at) <= 0
    let hasVoted = ballot.votedAt !== null
    let firstMissing = meeting.slots.find((slot) => ballot.missing.has(slot.id))?.id
    let isOrganiser = organiserParts !== undefined
    let isVoting = meeting.state === 'voting'
    /* The organiser's form folds into a line, opened at its own address (`14a`); anybody else's
       stands open while voting runs (`13a`). */
    let isFormShown = isVoteFormShown(meeting, organiserParts)
    let zone = sharedZoneName(meeting.slots.map((slot) => slot.startsAt))
    let isLineShown =
      !isFormShown && viewer.kind !== 'visitor' && (isVoting || meeting.state === 'pick')
    let changeItems: ActionMenuItem[] = [
      ...(organiserParts?.canEdit === true
        ? [
            {
              href: routes.meetings.edit.href({ key: meeting.key }),
              isDocument: true,
              isSameTab: true,
              label: 'Upravit schůzku',
            },
          ]
        : []),
      ...(organiserParts?.canInvite === true
        ? [
            {
              href: routes.meetings.invite.href({ key: meeting.key }),
              isDocument: true,
              isSameTab: true,
              label: 'Pozvat další',
            },
          ]
        : []),
      ...(organiserParts?.canTurnOnLink === true
        ? [
            {
              href: routes.meetings.askSharedOn.href({ key: meeting.key }),
              isDocument: true,
              isSameTab: true,
              label: 'Zapnout otevřený odkaz…',
            },
          ]
        : []),
      ...(organiserParts?.canExtend === true
        ? [
            {
              href: routes.meetings.askExtend.href({ key: meeting.key }),
              isDocument: true,
              isSameTab: true,
              label: 'Prodloužit hlasování…',
            },
          ]
        : []),
      ...(organiserParts?.canEditDetails === true
        ? [
            {
              href: routes.meetings.editDetails.href({ key: meeting.key }),
              isDocument: true,
              isSameTab: true,
              label: 'Upravit schůzku',
            },
          ]
        : []),
      ...(organiserParts?.canChangeDate === true
        ? [
            {
              href: routes.meetings.askChangeDate.href({ key: meeting.key }),
              isDocument: true,
              isSameTab: true,
              label: CHANGE_DATE_TEXT.ask,
            },
          ]
        : []),
    ]
    /* The end of the meeting last, parted from what keeps it going where anything does (`14q`). */
    let menuItems: ActionMenuItem[] =
      organiserParts?.canCancel === true
        ? [
            ...changeItems,
            ...(changeItems.length === 0 ? [] : [{ isSeparator: true } as const]),
            {
              href: routes.meetings.askCancel.href({ key: meeting.key }),
              isDocument: true,
              isSameTab: true,
              label: CANCEL_TEXT.ask,
              tone: 'danger',
            },
          ]
        : changeItems
    let waiting = withoutVote(meeting)
    let hasWaiting = waiting.domain.length + waiting.guests.length > 0
    let ownId = ballot.inviteeId

    let organiserFact =
      organiserParts === undefined ? tied`Organizuje ${organiserName}` : 'Organizujete vy'
    let facts = (
      event === null && formerDate === null
        ? [organiserFact, where, durationText(meeting.durationMinutes)]
        : [
            organiserParts === undefined ? organiserFact : null,
            meeting.place === '' ? null : meeting.place,
            viewer.kind === 'domain' && event !== null ? CONFIRMED_TEXT.calendar : null,
            invitedText(meeting.invitees.length),
          ]
    )
      .filter((fact) => fact !== null)
      .join(' · ')
    /* The facts belong to the date or to _Schůzka se nekoná._, so they stand under that line, and in
       the header only where there is none (`14e`, `14v`). */
    let hasDateBlock = event !== null || isCancelled

    let content = (
      <div mix={columnStyle}>
        <div mix={headStyle}>
          {viewer.kind !== 'domain' ? null : isArchived(meeting.state) ? (
            <ParentLink href={routes.archive.href()}>{ARCHIVE_TITLE}</ParentLink>
          ) : (
            <ParentLink href={routes.home.href()}>Schůzky</ParentLink>
          )}
          <DetailHeader>
            <DetailHeaderAbout>
              <PageTitle>{meeting.title}</PageTitle>
              <StatusTag detail={status.detail} tone={status.tone}>
                {status.label}
              </StatusTag>
              {hasDateBlock ? null : <DetailHeaderFacts>{facts}</DetailHeaderFacts>}
            </DetailHeaderAbout>
            {menuItems.length === 0 ? null : (
              <DetailHeaderActions>
                <ActionMenu
                  items={menuItems}
                  label={`Další akce schůzky ${meeting.title}`}
                  size="md"
                />
              </DetailHeaderActions>
            )}
          </DetailHeader>
          {!hasDateBlock ? null : (
            <div mix={linesStyle}>
              {event === null ? null : (
                <div mix={dateLinesStyle}>
                  <p mix={dateStyle}>{datedWindow(event)}</p>
                  {event.isMoved ? <p mix={dateFactsStyle}>{CONFIRMED_TEXT.moved}</p> : null}
                </div>
              )}
              {!isCancelled ? null : (
                <div mix={dateLinesStyle}>
                  <p mix={dateStyle}>{CANCEL_TEXT.notHeld}</p>
                  {formerDate === null ? null : (
                    <p mix={formerDateStyle}>{cancelledDateText(datedWindow(formerDate))}</p>
                  )}
                </div>
              )}
              <p mix={dateFactsStyle}>{facts}</p>
            </div>
          )}
        </div>
        {organiserParts?.cancelAttempt == null ? null : (
          <CancelAttemptCallout
            attempt={organiserParts.cancelAttempt}
            isCalendarAnswering={organiserParts.cancelAttempt.isCalendarAnswering}
            meetingKey={meeting.key}
          />
        )}
        {event === null ? null : (
          <div mix={linesStyle}>
            <div mix={linksStyle}>
              {viewer.kind !== 'domain' || event.htmlLink === null ? null : (
                <ButtonLink
                  href={event.htmlLink}
                  rel="noopener"
                  size="sm"
                  target="_blank"
                  variant="outline"
                >
                  {CONFIRMED_TEXT.openCalendar}
                  <NewTabMark />
                </ButtonLink>
              )}
              {!event.hasMeet ? null : event.meetLink === null ? (
                <span mix={metaStyle}>{CONFIRMED_TEXT.meetPending}</span>
              ) : (
                <ButtonLink
                  href={event.meetLink}
                  rel="noopener"
                  size="sm"
                  target="_blank"
                  variant="outline"
                >
                  {CONFIRMED_TEXT.openMeet}
                  <NewTabMark />
                </ButtonLink>
              )}
            </div>
            {viewer.kind === 'guest' && !isEventOver ? (
              <p mix={metaStyle}>{CONFIRMED_TEXT.guest}</p>
            ) : null}
          </div>
        )}
        {meeting.description === '' ? null : <p mix={descriptionStyle}>{meeting.description}</p>}
        {isOrganiser && deleted !== null ? (
          <Callout tone="warning">
            {hasDateAhead ? `${CONFIRMED_TEXT.deletedAgain} ` : null}
            {CONFIRMED_TEXT.deleted}
            <span mix={lineStyle}>{dateWindow(deleted.startsAt, deleted.endsAt)}</span>
          </Callout>
        ) : null}
        {organiserParts?.unreached == null ? null : (
          <Callout tone="error">
            {UNREACHED_TEXT[organiserParts.unreached.about]}
            <span mix={addressesStyle}>
              <CopyButton
                shown={organiserParts.unreached.addresses.join(', ')}
                value={organiserParts.unreached.addresses.join(', ')}
              />
            </span>
            <span mix={onceStyle}>{UNREACHED_TEXT.once}</span>
          </Callout>
        )}
        {organiserParts?.openLink == null ? null : (
          <OpenLinkBlock
            createdAt={organiserParts.openLink.createdAt}
            isFresh={organiserParts.openLink.isFresh}
            joined={organiserParts.openLink.joined}
            meetingKey={meeting.key}
            meetingTitle={meeting.title}
            url={organiserParts.openLink.url}
          />
        )}

        {!isLineShown || ownId === null ? null : (
          <div mix={linesStyle}>
            {ownVoteLine(
              meeting,
              ownId,
              hasVoted,
              isOrganiser && isVoting ? (
                <Link href={routes.meetings.editVote.href({ key: meeting.key })}>
                  {hasVoted ? 'Změnit' : 'Hlasovat'}
                </Link>
              ) : null,
            )}
            {isOrganiser || isVoting ? null : deleted === null ? (
              <p mix={metaStyle}>
                {hasVoted
                  ? tied`Hlas už nejde změnit. Termín vybírá organizátor.`
                  : tied`Hlasovat už nejde. Termín vybírá organizátor.`}
              </p>
            ) : (
              <p mix={metaStyle}>
                {hasVoted ? tied`Hlas už nejde změnit.` : tied`Hlasovat už nejde.`}{' '}
                {CONFIRMED_TEXT.void}
                <span mix={lineStyle}>{dateWindow(deleted.startsAt, deleted.endsAt)}</span>
                <span mix={lineStyle}>
                  {hasDateAhead ? CONFIRMED_TEXT.organiserPicks : CONFIRMED_TEXT.noDateLeft}
                </span>
              </p>
            )}
          </div>
        )}

        {!isFormShown ? null : (
          <DetailSection>
            <DetailSectionHead>
              <DetailSectionTitle
                isFocused={organiserParts?.isVoteFormOpen === true && firstMissing === undefined}
              >
                Váš hlas
              </DetailSectionTitle>
              {ballot.calendar.size === 0 ? null : (
                <DetailSectionActions>
                  <FillByCalendar
                    choices={choicesByCalendar(ballot.calendar).map(({ slotId, value }) => ({
                      name: choiceName(slotId),
                      value,
                    }))}
                    label={ESTIMATE_TEXT.fill}
                  />
                </DetailSectionActions>
              )}
            </DetailSectionHead>
            {/* A whole page loads (`data-rmx-document`), so that after an error page the browser's
                step back finds the vote filled in: within the page, a visitor's send leaves no step
                to go back to. */}
            <form
              action={
                viewer.kind === 'visitor'
                  ? routes.meetings.sharedSend.href({ key: meeting.key, token: viewer.linkKey })
                  : routes.meetings.vote.href({ key: meeting.key })
              }
              data-rmx-document
              method="post"
              mix={formStyle}
              noValidate
            >
              <CsrfField />
              {viewer.kind === 'guest' ? (
                <Field
                  error={viewer.nameError}
                  hint={
                    meeting.areVotesVisible
                      ? tied`Pod tímto jménem vás uvidí ostatní pozvaní.`
                      : tied`Vaše jméno uvidí jen organizátor schůzky.`
                  }
                  id="name"
                  isRequired
                  mix={nameStyle}
                >
                  <FieldLabel>Vaše jméno</FieldLabel>
                  <FieldInput
                    autocomplete="name"
                    autofocus={viewer.nameError !== undefined || undefined}
                    name="name"
                    value={viewer.name}
                  />
                </Field>
              ) : null}
              {viewer.kind === 'visitor' ? visitorFields(meeting, viewer) : null}
              <VoteDates zone={zone}>
                {meeting.slots.map((slot) => (
                  <VoteRow
                    calendar={ballot.calendar.get(slot.id)}
                    choice={ballot.choices.get(slot.id) ?? null}
                    day={longDay(slot.startsAt.toPlainDate())}
                    error={ballot.missing.has(slot.id) ? MISSING_CHOICE_MESSAGE : undefined}
                    hasFocus={slot.id === firstMissing}
                    isWithoutVote={ballot.withoutVote.has(slot.id)}
                    slotId={slot.id}
                    time={voteTime(slot.startsAt, meeting.durationMinutes, zone)}
                  />
                ))}
              </VoteDates>
              {viewer.kind === 'visitor' ? (
                <p mix={visitorTextStyle}>{VISITOR_TEXT.privacy(viewer.domain)}</p>
              ) : null}
              <div mix={actionsStyle}>
                {viewer.kind === 'visitor' ? (
                  <PendingSubmit
                    label={VISITOR_TEXT.submit}
                    pendingLabel={tied`Odesílá se…`}
                    size="md"
                  />
                ) : (
                  <PendingSubmit
                    isLockedUntilChange={hasVoted}
                    label={hasVoted ? 'Uložit změnu' : 'Odeslat hlas'}
                    pendingLabel={hasVoted ? 'Ukládá se změna…' : 'Odesílá se hlas…'}
                    size="md"
                  />
                )}
                {isOrganiser ? (
                  <Link href={routes.meetings.show.href({ key: meeting.key })}>Zpět</Link>
                ) : null}
                <p mix={metaStyle}>{metaText(ballot, viewer)}</p>
              </div>
            </form>
          </DetailSection>
        )}

        {accountPrompt === undefined ? null : (
          <AccountPrompt {...accountPrompt} meetingKey={meeting.key} />
        )}

        <DetailSection data-overview-section="">
          <DetailSectionTitle>
            {isOrganiser ? 'Hlasy' : 'Hlasy ostatních'}
            {votesHeading === null ? null : <HeadingCount>{votesHeading}</HeadingCount>}
          </DetailSectionTitle>
          {overview.kind === 'table' ? (
            <VoteOverview
              caption={isOrganiser ? 'Hlasy' : 'Hlasy ostatních'}
              columns={overview.columns}
              durationMinutes={meeting.durationMinutes}
              meetingKey={meeting.key}
              pickHref={
                isOrganiser && (isVoting || meeting.state === 'pick')
                  ? (slotId) =>
                      routes.meetings.askConfirm.href({ key: meeting.key, slot: String(slotId) })
                  : undefined
              }
              rows={overview.rows}
            />
          ) : (
            <p mix={hiddenStyle}>
              {viewer.kind === 'visitor'
                ? VISITOR_TEXT.hidden
                : tied`Schůzku organizuje ${organiserName}. Z ostatních pozvaných vidí váš hlas jen organizátor.`}
            </p>
          )}
          {overview.kind === 'table' && overview.hasEstimates ? (
            <p mix={metaStyle}>
              {ESTIMATE_TEXT.explained}
              {overview.isCalendarSilent ? ` ${ESTIMATE_TEXT.silent}` : null}
            </p>
          ) : null}
          {overview.kind === 'table' && overview.isBegunSkipped ? (
            <p mix={metaStyle}>{CONFIRMED_TEXT.begunSkipped}</p>
          ) : null}
          {isOrganiser && overview.kind === 'table' && isTieBroken(overview.columns) ? (
            <p mix={metaStyle}>
              {tied`Při shodě rozhoduje méně Nemůžu, pak více Když to bude nutné.`}
            </p>
          ) : null}
          {isOrganiser && hasWaiting && !isCancelled ? (
            <div mix={withoutRowStyle}>
              <p mix={hiddenStyle}>{tied`Bez hlasu: ${withoutVoteText(waiting)}.`}</p>
              {!isVoting ? null : organiserParts?.reminderRefusal == null ? (
                <form action={routes.meetings.remind.href({ key: meeting.key })} method="post">
                  <CsrfField />
                  <Button size="sm" type="submit" variant="outline">
                    Připomenout
                  </Button>
                </form>
              ) : (
                <p mix={metaStyle}>{organiserParts.reminderRefusal}</p>
              )}
            </div>
          ) : null}
        </DetailSection>
      </div>
    )

    return (
      <Document title={meeting.title}>
        {viewer.kind === 'domain' ? (
          <Layout
            active={isArchived(meeting.state) ? 'archive' : 'meetings'}
            isGrowing
            isInert={organiserParts?.question !== undefined}
            title={meeting.title}
            toast={toast}
            user={viewer.user}
          >
            {content}
          </Layout>
        ) : (
          <GuestLayout
            email={viewer.kind === 'guest' ? viewer.email : undefined}
            isVoting={isVoting}
            isGrowing
            toast={toast}
          >
            {content}
          </GuestLayout>
        )}
        {questionDialog(meeting.key, organiserParts?.question)}
      </Document>
    )
  }
}
