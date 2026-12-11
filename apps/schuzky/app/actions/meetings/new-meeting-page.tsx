import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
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
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { SegmentedChoice } from '@vednemesicnik/ui/public/segmented-choice/component.tsx'
import { SegmentedChoiceOption } from '@vednemesicnik/ui/public/segmented-choice-option/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  FIELDS,
  MAX_OTHER_DURATION,
  type MeetingFormErrors,
  type MeetingFormValues,
  MIN_OTHER_DURATION,
} from '../../domain/meeting-form.ts'
import type { InvitedPerson, InviteeChoice } from '../../domain/public/invitees.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import type { PageToast } from '../../ui/toast.server.ts'
import { Document } from '../document.tsx'
import { INVITEES_FIELD_ID, InviteePicker } from './public/invitee-picker.tsx'
import { OpenLinkCheck } from './public/open-link-check.tsx'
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

/* The form at the design system's form measure, at the page's left edge, as Nastavení. */
const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '28px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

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

/* The hairline between the sections, as the design system's detail column draws it. */
const partStyle = css({ borderTop: '1px solid var(--border)', paddingTop: '24px' })

/*
 * _Jiná_ opens the field for minutes, by the radio's own state: no script decides it. The
 * wrapper marks itself, and the minutes stand hidden until the radio is checked.
 */
const durationStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
  '& [data-other-duration]': { display: 'none' },
  '&:has(input[value="other"]:checked) [data-other-duration]': { display: 'flex' },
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

/* The switch as wide as its options, not the column, as Settings' _Účet_ / _Skupinu_. */
const choiceStyle = css({ alignSelf: 'flex-start' })

/* A short value in a short box; its label and hint keep the column's width. */
const shortInputStyle = css({ maxWidth: '12rem' })

const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
})

const noteStyle = css({
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  margin: 0,
})

const DURATION_LABELS: readonly { label: string; value: string }[] = [
  { label: '0,5 h', value: '30' },
  { label: '1 h', value: '60' },
  { label: '1,5 h', value: '90' },
  { label: '2 h', value: '120' },
  { label: 'Jiná', value: 'other' },
]

/**
 * _Nová schůzka_ (`12a`, `12b`, `12c`) without the free/busy column: what it is about, whom it
 * invites, when, and whether the invitees see each other's votes. A refused form comes back as it
 * was sent, each error at its field, and a daily cap as a warning over the form.
 */
export function NewMeetingPage(handle: Handle<NewMeetingPageProps>) {
  return () => {
    let { choices, domain, errors, formCallout, minDay, organiser, toast, user, values } =
      handle.props
    /* A refused form comes back with focus on its first error in the page's order; a date row's
       error focuses the dates as a group. */
    let firstInError = FOCUS_ORDER.find((key) =>
      key === 'slots'
        ? errors.slots !== undefined || errors.slotRows !== undefined
        : errors[key] !== undefined,
    )
    let focusOn = (key: (typeof FOCUS_ORDER)[number]): true | undefined =>
      key === firstInError ? true : undefined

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

              <DetailSection mix={partStyle}>
                <DetailSectionTitle>O schůzce</DetailSectionTitle>
                <Field error={errors.title} id="title" isRequired>
                  <FieldLabel>Název</FieldLabel>
                  <FieldInput
                    autofocus={focusOn('title')}
                    defaultValue={values.title}
                    name={FIELDS.title}
                  />
                </Field>
                <Field
                  error={errors.description}
                  hint={tied`Prostý text, nejvýš 1 000 znaků. Popis bude i v e-mailové pozvánce.`}
                  id="description"
                  isOptional
                >
                  <FieldLabel>Popis</FieldLabel>
                  <FieldTextarea
                    autofocus={focusOn('description')}
                    defaultValue={values.description}
                    name={FIELDS.description}
                    rows={4}
                  />
                </Field>
                <Field error={errors.place} id="place" isOptional>
                  <FieldLabel>Místo</FieldLabel>
                  <FieldInput
                    autofocus={focusOn('place')}
                    defaultValue={values.place}
                    name={FIELDS.place}
                  />
                </Field>
                <Check
                  defaultChecked={values.hasMeet}
                  hint={tied`Odkaz se vytvoří s událostí v kalendáři při potvrzení termínu.`}
                  name={FIELDS.hasMeet}
                >
                  Přidat odkaz na Google Meet
                </Check>
              </DetailSection>

              <DetailSection data-invitees="" mix={partStyle}>
                <DetailSectionTitle>Pozvaní</DetailSectionTitle>
                <InviteePicker
                  choices={choices}
                  directoryHref={routes.meetings.directory.href()}
                  domain={domain}
                  error={errors.invitees}
                  hasFocus={firstInError === 'invitees'}
                  openLinkName={FIELDS.openLink}
                  organiser={organiser}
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
                <div mix={durationStyle}>
                  <FieldGroup
                    autofocus={focusOn('duration')}
                    error={errors.duration}
                    id="duration"
                    tabIndex={-1}
                  >
                    <FieldGroupLegend>Délka schůzky</FieldGroupLegend>
                    <SegmentedChoice mix={choiceStyle}>
                      {DURATION_LABELS.map(({ label, value }) => (
                        <SegmentedChoiceOption
                          defaultChecked={values.duration === value}
                          name={FIELDS.duration}
                          value={value}
                        >
                          {label}
                        </SegmentedChoiceOption>
                      ))}
                    </SegmentedChoice>
                  </FieldGroup>
                  <Field
                    data-other-duration=""
                    hint={tied`${MIN_OTHER_DURATION} až ${MAX_OTHER_DURATION} celých minut.`}
                    id="duration-other"
                  >
                    <FieldLabel>Délka v minutách</FieldLabel>
                    <FieldInput
                      defaultValue={values.durationOther}
                      inputmode="numeric"
                      max={MAX_OTHER_DURATION}
                      min={MIN_OTHER_DURATION}
                      mix={shortInputStyle}
                      name={FIELDS.durationOther}
                      type="number"
                    />
                  </Field>
                </div>
                <FieldGroup
                  autofocus={focusOn('slots')}
                  error={errors.slots}
                  id="slots"
                  isRequired
                  tabIndex={-1}
                >
                  <FieldGroupLegend>Navržené termíny</FieldGroupLegend>
                  <SlotRows minDay={minDay} rowErrors={errors.slotRows ?? {}} rows={values.slots} />
                </FieldGroup>
                <Field
                  error={errors.deadline}
                  hint={tied`Den před koncem připomene aplikace hlasování těm, kdo ještě nehlasovali.`}
                  id="deadline"
                  isRequired
                >
                  <FieldLabel>Hlasovat do</FieldLabel>
                  <FieldInput
                    autofocus={focusOn('deadline')}
                    defaultValue={values.deadline}
                    min={minDay}
                    mix={shortInputStyle}
                    name={FIELDS.deadline}
                    type="date"
                  />
                </Field>
              </DetailSection>

              <DetailSection mix={partStyle}>
                <DetailSectionTitle>Hlasy</DetailSectionTitle>
                <Check
                  defaultChecked={values.areVotesVisible}
                  hint={
                    <>
                      <span data-votes-hint="plain">
                        {tied`Když jsou hlasy vidět, pozvaní snáz najdou společný termín. Při vypnuté volbě vidíte hlasy ostatních jen vy.`}
                      </span>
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
                  Zrušit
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
