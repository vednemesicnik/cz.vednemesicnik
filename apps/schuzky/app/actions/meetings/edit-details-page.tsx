import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { FIELD_LABEL_LOOK } from '@vednemesicnik/ui/public/field-label-style.ts'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Meeting } from '../../data/meetings.server.ts'
import { DETAILS } from '../../domain/detail-texts.ts'
import { type DetailsForm, DRAWN_FIELDS, DRAWN_PREFIX } from '../../domain/details-change.ts'
import type { MeetingFormErrors } from '../../domain/meeting-form.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { AboutSection } from './about-section.tsx'
import { CalendarName } from './calendar-name.tsx'
import { CHANGE_DATE_TEXT } from './change-date-text.ts'
import { CONFIRMED_TEXT } from './confirmed-text.ts'
import { datedWindow } from './date-window.ts'
import { DETAILS_TEXT } from './edit-details-text.ts'
import { EDIT_TEXT } from './edit-text.ts'
import { eventGuestsText } from './event-guests-text.ts'
import { guestsToldOfPlaceText } from './guest-news-text.ts'
import { actionsStyle, columnStyle, headStyle, noteStyle, partStyle } from './form-style.ts'
import { FreshOnReturn } from './public/fresh-on-return.tsx'

export type TextErrors = Pick<MeetingFormErrors, 'description' | 'place' | 'title'>

/** Over the form: why it was not saved, and that what was typed is worth taking along. */
export type SaveCallout = { message: string; note?: string }

export type EditDetailsPageProps = {
  callout?: SaveCallout
  /** Whether the date can be changed now: not while a cancellation waits, either. */
  canChangeDate: boolean
  /** Whether another proposed date is left to move the meeting to. */
  hasDateLeft: boolean
  errors: TextErrors
  form: DetailsForm
  meeting: Meeting
  toast?: PageToast
  user: SignedInUser
}

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '28px' })

const dateStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '6px',
})

const dateLabelStyle = css({ ...FIELD_LABEL_LOOK, margin: 0 })

/* The link beside the date while both fit, under it on a phone. */
const dateRowStyle = css({
  alignItems: 'baseline',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: 'var(--font-size-sm)',
  gap: '4px 16px',
})

const dateValueStyle = css({
  color: 'var(--text-primary)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-medium)',
  margin: 0,
})

const calloutNoteStyle = css({
  display: 'block',
  fontSize: 'var(--font-size-sm)',
  marginTop: '8px',
})

const buttonsStyle = css({ display: 'flex', flexDirection: 'column', gap: '12px' })

/**
 * _Upravit schůzku_ of a confirmed meeting (`14z`, `14aa`): its title, description and place. The
 * date stands over the form as text, since it is changed elsewhere, and the sentence over the
 * buttons says whom Google tells, and when the app writes to the guests too.
 */
export function EditDetailsPage(handle: Handle<EditDetailsPageProps>) {
  return () => {
    let { callout, canChangeDate, errors, form, hasDateLeft, meeting, toast, user } = handle.props
    let invited = meeting.invitees.length
    let guests = meeting.invitees.filter((each) => each.kind === 'guest').length
    let { confirmedEvent: event } = meeting
    let back = routes.meetings.show.href({ key: meeting.key })

    return (
      <Document title="Upravit schůzku">
        <Layout active="meetings" title="Upravit schůzku" toast={toast} user={user}>
          <div mix={columnStyle}>
            <div mix={headStyle}>
              <ParentLink href={back}>{meeting.title}</ParentLink>
              <PageTitle>Upravit schůzku</PageTitle>
            </div>

            {event === null ? null : (
              <div mix={dateStyle}>
                <p mix={dateLabelStyle}>{DETAILS_TEXT.date}</p>
                <div mix={dateRowStyle}>
                  <div>
                    <p mix={dateValueStyle}>{datedWindow(event)}</p>
                    {event.isMoved ? <p mix={noteStyle}>{CONFIRMED_TEXT.moved}</p> : null}
                  </div>
                  {canChangeDate ? (
                    <Link
                      data-rmx-document
                      href={routes.meetings.askChangeDate.href({ key: meeting.key })}
                    >
                      {CHANGE_DATE_TEXT.ask}
                    </Link>
                  ) : null}
                </div>
                {hasDateLeft ? null : <p mix={noteStyle}>{DETAILS_TEXT.noDateLeft}</p>}
              </div>
            )}

            {callout === undefined ? null : (
              <div autofocus tabIndex={-1}>
                <Callout tone="error">
                  {callout.message}
                  {callout.note === undefined ? null : (
                    <span mix={calloutNoteStyle}>{callout.note}</span>
                  )}
                </Callout>
              </div>
            )}

            {/* A whole page loads (`data-rmx-document`), as the form of a voting meeting's. */}
            <form
              action={routes.meetings.saveDetails.href({ key: meeting.key })}
              data-rmx-document
              method="post"
              mix={formStyle}
              noValidate
            >
              <CsrfField />
              <FreshOnReturn drawnPrefix={DRAWN_PREFIX} />
              <RequiredLegend />
              {DETAILS.map((name) =>
                form.drawn[name] === undefined ? null : (
                  <input name={DRAWN_FIELDS[name]} type="hidden" value={form.drawn[name]} />
                ),
              )}
              <AboutSection
                descriptionHint={EDIT_TEXT.descriptionHint}
                errors={errors}
                focused={DETAILS.find((name) => errors[name] !== undefined)}
                values={form}
              />

              <div mix={[partStyle, buttonsStyle]}>
                {event === null ? null : (
                  <p mix={noteStyle}>
                    {tied`Pokud něco změníte, změna se při uložení zapíše i do kalendáře `}
                    <CalendarName name={event.calendar.name} />
                    {/* Nobody but the organiser is invited: Google has no guest to tell. */}
                    {invited === 1
                      ? '.'
                      : tied`. Kalendář Google ji pošle ${eventGuestsText({ guests, invited })}.`}
                    {guests === 0 ? null : ` ${guestsToldOfPlaceText(guests)}`}
                  </p>
                )}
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
