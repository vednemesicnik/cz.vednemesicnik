import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { Check } from '@vednemesicnik/ui/public/check/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import {
  FIELDS,
  type MeetingFormErrors,
  type MeetingFormValues,
} from '../../domain/meeting-form.ts'
import type { InvitedPerson, InviteeChoice } from '../../domain/public/invitees.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { AboutSection } from './about-section.tsx'
import { DeadlineField } from './deadline-field.tsx'
import { DurationField } from './duration-field.tsx'
import { actionsStyle, columnStyle, headStyle, noteStyle, partStyle } from './form-style.ts'
import { INVITEES_FIELD_ID, InviteePicker } from './public/invitee-picker.tsx'
import { OpenLinkCheck } from './public/open-link-check.tsx'
import { VOTES_HINT } from './edit-text.ts'
import { SlotRows } from './public/slot-rows.tsx'

/** A warning over the whole form: a daily cap reached (`12a`). */
export type FormCallout = { message: string }

export type NewMeetingPageProps = {
  /** Who is invited so far, with a group's members where the server knows them. */
  choices: InviteeChoice[]
  /** Without the `@`. */
  domain: string
  errors: MeetingFormErrors
  /** Over the form: the meetings or the e-mails of the day used up. */
  formCallout?: FormCallout
  /** Today in Prague, the first day a date may be. */
  minDay: string
  /** The moment the page is drawn for: which dates have begun. */
  at: Temporal.Instant
  organiser: InvitedPerson
  toast?: PageToast
  user: SignedInUser
  values: MeetingFormValues
}

/** An empty form, as `/new` first draws it: a length of 1 h and the votes visible (`12a`). */
export function emptyMeetingForm(submission: string): MeetingFormValues {
  return {
    areVotesVisible: true,
    deadline: '',
    description: '',
    duration: '60',
    durationOther: '',
    groups: [],
    hasMeet: false,
    hasOpenLink: false,
    invitees: [],
    invitedTyped: '',
    place: '',
    slots: [],
    submission,
    title: '',
  }
}

/*
 * The form follows _Vytvořit otevřený odkaz_ (`FIELDS.openLink`) by the box's own state (`17a`):
 * the invitee field marked `(nepovinné)` rather than `*`, and the votes' hint saying who sees
 * them with the link.
 */
const formStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '28px',
  '& [data-invitees-optional], & [data-votes-hint="link"]': { display: 'none' },
  '&:has(input[name="open_link"]:checked) [data-invitees] [data-field-required]': {
    display: 'none',
  },
  '&:has(input[name="open_link"]:checked) [data-invitees-optional]': { display: 'inline' },
  '&:has(input[name="open_link"]:checked) [data-votes-hint="plain"]': { display: 'none' },
  '&:has(input[name="open_link"]:checked) [data-votes-hint="link"]': { display: 'inline' },
})

/** The fields a refused form can focus, in the page's order. */
const FOCUS_ORDER = [
  'title',
  'description',
  'place',
  'invitees',
  'duration',
  'slots',
  'deadline',
] as const

/**
 * _Nová schůzka_ (`12a`–`12e`): what it is about, whom it invites, when and who is free then, and
 * whether the invitees see each other's votes. A refused form comes back as it was sent, each error
 * at its field, and a daily cap as a warning over the form.
 */
export function NewMeetingPage(handle: Handle<NewMeetingPageProps>) {
  return () => {
    let { at, choices, domain, errors, formCallout, minDay, organiser, toast, user, values } =
      handle.props
    /* A refused form comes back with focus on its first error in the page's order; a date row's
       error focuses the dates as a group. */
    let firstInError = FOCUS_ORDER.find((key) =>
      key === 'slots'
        ? errors.slots !== undefined || errors.slotRows !== undefined
        : errors[key] !== undefined,
    )

    return (
      <Document title="Nová schůzka">
        <Layout active="meetings" title="Nová schůzka" toast={toast} user={user}>
          <div mix={columnStyle}>
            <div mix={headStyle}>
              <ParentLink href={routes.home.href()}>Schůzky</ParentLink>
              <PageTitle>Nová schůzka</PageTitle>
              <RequiredLegend />
            </div>

            {formCallout === undefined ? null : (
              <Callout tone="warning">{formCallout.message}</Callout>
            )}

            {/* A whole page loads (`data-rmx-document`): within the page, the runtime would keep the
                islands' first rows and chips, and a refused row would not show its error. */}
            <form
              action={routes.meetings.create.href()}
              data-rmx-document
              method="post"
              mix={formStyle}
              noValidate
            >
              <CsrfField />
              <input name={FIELDS.submission} type="hidden" value={values.submission} />

              <AboutSection
                descriptionHint={tied`Prostý text, nejvýš 1 000 znaků. Popis bude i v e-mailové pozvánce.`}
                errors={errors}
                focused={firstInError}
                values={values}
              >
                <Check
                  defaultChecked={values.hasMeet}
                  hint={tied`Odkaz se vytvoří s událostí v kalendáři při potvrzení termínu.`}
                  name={FIELDS.hasMeet}
                >
                  Přidat odkaz na Google Meet
                </Check>
              </AboutSection>

              <DetailSection data-invitees="" mix={partStyle}>
                <DetailSectionTitle>Pozvaní</DetailSectionTitle>
                <InviteePicker
                  choices={choices}
                  directoryHref={routes.meetings.directory.href()}
                  domain={domain}
                  error={errors.invitees}
                  hasFocus={firstInError === 'invitees'}
                  meeting={{ kind: 'new', openLinkName: FIELDS.openLink, organiser }}
                  typed={values.invitedTyped}
                />
                <OpenLinkCheck
                  inviteesId={INVITEES_FIELD_ID}
                  isChecked={values.hasOpenLink}
                  name={FIELDS.openLink}
                  votesName={FIELDS.areVotesVisible}
                />
              </DetailSection>

              <DetailSection mix={partStyle}>
                <DetailSectionTitle>Termíny</DetailSectionTitle>
                <DurationField
                  error={errors.duration}
                  hasFocus={firstInError === 'duration'}
                  values={values}
                />
                <FieldGroup
                  autofocus={firstInError === 'slots' || undefined}
                  error={errors.slots}
                  id="slots"
                  isRequired
                  tabIndex={-1}
                >
                  <FieldGroupLegend>Navržené termíny</FieldGroupLegend>
                  <SlotRows
                    availability={{
                      href: routes.meetings.newAvailability.href(),
                      organiser: organiser.email,
                    }}
                    minDay={minDay}
                    now={at.epochMilliseconds}
                    rowErrors={errors.slotRows ?? {}}
                    rows={values.slots}
                  />
                </FieldGroup>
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
                  hint={
                    <>
                      <span data-votes-hint="plain">{VOTES_HINT}</span>
                      <span data-votes-hint="link">
                        {tied`Když tuto volbu zapnete, jména a hlasy uvidí každý, kdo má otevřený odkaz.`}
                      </span>
                    </>
                  }
                  name={FIELDS.areVotesVisible}
                >
                  Pozvaní vidí, jak hlasovali ostatní
                </Check>
              </DetailSection>

              <div mix={actionsStyle}>
                <Button type="submit">Založit a pozvat</Button>
                <ButtonLink href={routes.home.href()} tone="neutral" variant="ghost">
                  Zpět na přehled
                </ButtonLink>
              </div>
              <p
                mix={noteStyle}
              >{tied`Po založení začne aplikace rozesílat e-mailové pozvánky.`}</p>
            </form>
          </div>
        </Layout>
      </Document>
    )
  }
}
