import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Meeting } from '../../data/meetings.server.ts'
import { DRAWN_PREFIX } from '../../domain/details-change.ts'
import { drawnValueFields, hasStart, startValue } from '../../domain/drawn-edit.ts'
import {
  areVotesLockedHidden,
  EDIT_FIELDS,
  type EditFormErrors,
  type EditFormValues,
  editableOf,
  storedForm,
} from '../../domain/meeting-edit.ts'
import { FIELDS } from '../../domain/meeting-form.ts'
import { BEGUN_LABEL } from '../../domain/public/estimate-words.ts'
import { pragueInstant, shortDay, timeRange } from '../../domain/time.ts'
import { slotTotals } from '../../domain/votes.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { messageStyle } from '../../ui/message-style.ts'
import { Document } from '../document.tsx'
import { AboutSection } from './about-section.tsx'
import { DeadlineField } from './deadline-field.tsx'
import { DurationField } from './duration-field.tsx'
import { datesChangedText, EDIT_TEXT, lockedLead, removalText, VOTES_HINT } from './edit-text.ts'
import {
  actionsStyle,
  columnStyle,
  headStyle,
  noteStyle,
  partStyle,
  shortInputStyle,
} from './form-style.ts'
import { durationText } from './meeting-page.tsx'
import { FreshOnReturn } from './public/fresh-on-return.tsx'
import { type ProposedDate, ProposedDates } from './public/proposed-dates.tsx'
import { totalsText } from './totals-text.ts'
import { SlotRows } from './public/slot-rows.tsx'

/** Over the form: why nothing was saved. */
export type EditCallout = { message: string; tone: 'error' | 'warning' }

export type EditMeetingPageProps = {
  errors: EditFormErrors
  formCallout?: EditCallout
  /** The meeting as it is now, which decides what the form locks. */
  meeting: Meeting
  /** The moment the page is drawn for: which dates have begun. */
  at: Temporal.Instant
  /** E-mails the organiser may still send today. */
  remainingEmails: number
  /** Today in Prague, the first day a date may be. */
  minDay: string
  toast?: PageToast
  user: SignedInUser
  values: EditFormValues
}

/*
 * The sentence over the buttons follows the dates by what the form holds: a date marked _Odebrat_
 * (`EDIT_FIELDS.removeSlot`) or rows with other dates than the meeting's. Both sentences share a
 * cell, so the buttons under them stay where they are.
 */
const formStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '28px',
  '& [data-mail]': { gridArea: '1 / 1' },
  '& [data-mail="changed"]': { visibility: 'hidden' },
  '&:has(input[name="remove_slot"]:checked, [data-dates-changed]) [data-mail="changed"]': {
    visibility: 'visible',
  },
  '&:has(input[name="remove_slot"]:checked, [data-dates-changed]) [data-mail="unchanged"]': {
    visibility: 'hidden',
  },
})

const mailStyle = css({ display: 'grid' })

const buttonsStyle = css({ display: 'flex', flexDirection: 'column', gap: '12px' })

/** The fields a refused form can focus, in the page's order. */
const FOCUS_ORDER = [
  'title',
  'description',
  'place',
  'duration',
  'slots',
  'slotRows',
  'deadline',
] as const

function hasBegun(start: Temporal.PlainDateTime, at: Temporal.Instant): boolean {
  return Temporal.Instant.compare(pragueInstant(start), at) <= 0
}

/** The dates of a meeting somebody has voted on, as `14f` lists them. */
function proposedDates(
  meeting: Meeting,
  values: EditFormValues,
  at: Temporal.Instant,
): ProposedDate[] {
  let totals = slotTotals(meeting)
  return meeting.slots.map((slot, index) => {
    let votes = totals[index]!
    return {
      id: slot.id,
      isRemoved: hasStart(values.removedStarts, slot.startsAt),
      label: `${shortDay(slot.startsAt.toPlainDate())}, ${timeRange(slot.startsAt, meeting.durationMinutes)}`,
      removal: removalText(votes.yes + votes.maybe + votes.no),
      value: startValue(slot.startsAt),
      votes: hasBegun(slot.startsAt, at)
        ? `${tied`${BEGUN_LABEL}`} · ${totalsText(votes)}`
        : totalsText(votes),
    }
  })
}

/**
 * _Upravit schůzku_ (`14f`, `14g`): `12a`'s form without the invitees and Google Meet. Before the
 * first vote everything in it changes; after it the length and the proposed dates are locked, a
 * date is added or removed, and the votes can only be hidden.
 */
export function EditMeetingPage(handle: Handle<EditMeetingPageProps>) {
  return () => {
    let { at, errors, formCallout, meeting, minDay, remainingEmails, toast, user, values } =
      handle.props
    let current = editableOf(meeting)
    let isVotesLocked = areVotesLockedHidden(current)
    let voters = meeting.invitees.filter((invitee) => invitee.votedAt !== null)
    let others = voters.filter((voter) => voter.email !== meeting.organiser)
    /* The message over the form is read first; the fields' own errors stand where they are. */
    let firstInError =
      formCallout !== undefined ? undefined : FOCUS_ORDER.find((key) => errors[key] !== undefined)
    let availability = {
      href: routes.meetings.availability.href({ key: meeting.key }),
      organiser: meeting.organiser,
      people: meeting.invitees.map(({ email, name }) => ({ email, name })),
    }
    let back = routes.meetings.show.href({ key: meeting.key })

    return (
      <Document title="Upravit schůzku">
        <Layout active="meetings" title="Upravit schůzku" toast={toast} user={user}>
          <div mix={columnStyle}>
            <div mix={headStyle}>
              <ParentLink href={back}>{meeting.title}</ParentLink>
              <PageTitle>Upravit schůzku</PageTitle>
              {current.hasVotes ? (
                <PageLead>{lockedLead(voters.length, meeting.invitees.length)}</PageLead>
              ) : null}
              <RequiredLegend />
            </div>

            {formCallout === undefined ? null : (
              <div autofocus mix={messageStyle} tabIndex={-1}>
                <Callout tone={formCallout.tone}>{formCallout.message}</Callout>
              </div>
            )}

            {/* A whole page loads (`data-rmx-document`), as _Nová schůzka_'s: within the page the
                islands would keep the rows and the marks a refused form had. */}
            <form
              action={routes.meetings.saveEdit.href({ key: meeting.key })}
              data-rmx-document
              method="post"
              mix={formStyle}
              noValidate
            >
              <CsrfField />
              <FreshOnReturn drawnPrefix={DRAWN_PREFIX} />
              {values.drawn.hasVotes ? (
                <input name={EDIT_FIELDS.drawnVoted} type="hidden" value="1" />
              ) : null}
              {drawnValueFields(values.drawn.values).map(({ name, value }) => (
                <input name={name} type="hidden" value={value} />
              ))}

              <AboutSection
                descriptionHint={EDIT_TEXT.descriptionHint}
                errors={errors}
                focused={firstInError}
                values={values}
              />

              <DetailSection mix={partStyle}>
                <DetailSectionTitle>Termíny</DetailSectionTitle>
                {current.hasVotes ? (
                  <>
                    <Field hint={EDIT_TEXT.lengthHint} id="duration">
                      <FieldLabel>Délka schůzky</FieldLabel>
                      <FieldInput
                        isLocked
                        mix={shortInputStyle}
                        value={durationText(meeting.durationMinutes)}
                      />
                    </Field>
                    <FieldGroup
                      autofocus={firstInError === 'slots' || undefined}
                      error={errors.slots}
                      hint={EDIT_TEXT.datesHint}
                      id="slots"
                      tabIndex={-1}
                    >
                      <FieldGroupLegend>Navržené termíny</FieldGroupLegend>
                      <ProposedDates
                        dates={proposedDates(meeting, values, at)}
                        name={EDIT_FIELDS.removeSlot}
                      />
                    </FieldGroup>
                    <FieldGroup
                      autofocus={firstInError === 'slotRows' || undefined}
                      id="new-slots"
                      tabIndex={-1}
                    >
                      <FieldGroupLegend>Nové termíny</FieldGroupLegend>
                      <SlotRows
                        areOnlyNew
                        availability={availability}
                        minDay={minDay}
                        now={at.epochMilliseconds}
                        rowErrors={errors.slotRows ?? {}}
                        rows={values.slots}
                        storedRows={[]}
                      />
                    </FieldGroup>
                  </>
                ) : (
                  <>
                    <DurationField
                      error={errors.duration}
                      hasFocus={firstInError === 'duration'}
                      values={values}
                    />
                    <FieldGroup
                      autofocus={
                        firstInError === 'slots' || firstInError === 'slotRows' || undefined
                      }
                      error={errors.slots}
                      id="slots"
                      isRequired
                      tabIndex={-1}
                    >
                      <FieldGroupLegend>Navržené termíny</FieldGroupLegend>
                      <SlotRows
                        availability={availability}
                        minDay={minDay}
                        now={at.epochMilliseconds}
                        rowErrors={errors.slotRows ?? {}}
                        rows={values.slots}
                        storedRows={storedForm(current).slots}
                      />
                    </FieldGroup>
                  </>
                )}
                <DeadlineField
                  error={errors.deadline}
                  hasFocus={firstInError === 'deadline'}
                  minDay={minDay}
                  value={values.deadline}
                />
              </DetailSection>

              <DetailSection mix={partStyle}>
                <DetailSectionTitle>Hlasy</DetailSectionTitle>
                <Check
                  defaultChecked={values.areVotesVisible}
                  disabled={isVotesLocked}
                  hint={
                    isVotesLocked
                      ? EDIT_TEXT.votesHidden
                      : current.hasVotes
                        ? EDIT_TEXT.votesVisible
                        : VOTES_HINT
                  }
                  name={FIELDS.areVotesVisible}
                >
                  Pozvaní vidí, jak hlasovali ostatní
                </Check>
              </DetailSection>

              <div mix={[partStyle, buttonsStyle]}>
                <div mix={[mailStyle, noteStyle]} role="status">
                  <span data-mail="unchanged">{EDIT_TEXT.datesUnchanged}</span>
                  <span data-mail="changed">
                    {datesChangedText(
                      others.length,
                      voters.length > others.length,
                      remainingEmails,
                    )}
                  </span>
                </div>
                <div mix={actionsStyle}>
                  <PendingSubmit label="Uložit schůzku" pendingLabel="Ukládá se…" size="md" />
                  <ButtonLink href={back} tone="neutral" variant="ghost">
                    Zpět na schůzku
                  </ButtonLink>
                </div>
              </div>
            </form>
          </div>
        </Layout>
      </Document>
    )
  }
}
