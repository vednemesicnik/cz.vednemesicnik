import type { Handle } from 'remix/component'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RadioRowTag } from '@vednemesicnik/ui/public/radio-row-tag/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { ACCEPT_FIELDS, NEW_PERSON } from '../../../domain/acceptance-form.ts'
import type { RosterPerson } from '../../../domain/roster.ts'
import { currentRoles, MATCH_LABELS, standingText } from './roster-words.ts'

export type PersonChoiceProps = {
  /** The enrolment's address, which a match's others are told from. */
  applicantEmail: string
  applicantName: string
  /** The chosen ID or `NEW_PERSON`; `null` while nobody is. */
  choice: string | null
  isFocused: boolean
  isMissing: boolean
  /** The IDs offered (`acceptChoices`). */
  offered: readonly string[]
  people: readonly RosterPerson[]
}

/** The person's addresses besides the applicant's, by which an editor knows them. */
function OtherEmails(handle: Handle<{ emails: readonly string[] }>) {
  return () => {
    let { emails } = handle.props
    return (
      <RadioRowDetail>
        {emails.length === 1 ? tied`Další e-mail: ` : tied`Další e-maily: `}
        {emails.map((email, index) => (
          <>
            {index === 0 ? null : ', '}
            <EmailAddress email={email} />
          </>
        ))}
      </RadioRowDetail>
    )
  }
}

/**
 * Who on the roster is accepted (`22e`), the strongest match first and a new person last. Nobody is
 * chosen ahead: a mistake would publish somebody else's name and cannot be taken back.
 */
export function PersonChoice(handle: Handle<PersonChoiceProps>) {
  return () => {
    let { applicantEmail, applicantName, choice, isFocused, isMissing, offered, people } =
      handle.props
    return (
      <FieldGroup
        error={isMissing ? tied`Vyberte, koho přijímáte.` : undefined}
        hint={tied`Člověku ze soupisky přibydou vybrané role, které ještě nemá. E-mail z přihlášky se přidá, pokud ho ještě nemá tento člověk ani nikdo stejného jména. Jméno v soupisce se nezmění a do hodiny bude na webu.`}
        id="accepted-person"
        isRequired
      >
        <FieldGroupLegend>{tied`Koho přijímáte`}</FieldGroupLegend>
        <RadioRowGroup>
          {people.map((person, index) => {
            let otherEmails = person.emails.filter((email) => email !== applicantEmail)
            return (
              <RadioRow
                autofocus={isFocused && index === 0 ? true : undefined}
                defaultChecked={choice === person.id}
                key={person.id}
                name={ACCEPT_FIELDS.person}
                value={person.id}
              >
                <span>{person.name}</span>
                <RadioRowTag>{MATCH_LABELS[person.match]}</RadioRowTag>
                <RadioRowDetail>{standingText(person)}</RadioRowDetail>
                <RadioRowDetail>{currentRoles(person)}</RadioRowDetail>
                {otherEmails.length === 0 ? null : <OtherEmails emails={otherEmails} />}
              </RadioRow>
            )
          })}
          {offered.includes(NEW_PERSON) ? (
            <RadioRow
              defaultChecked={choice === NEW_PERSON}
              name={ACCEPT_FIELDS.person}
              value={NEW_PERSON}
            >
              <span>{tied`Nový člověk`}</span>
              <RadioRowDetail>
                {tied`Jméno v soupisce: ${applicantName}. V redakci od dneška.`}
              </RadioRowDetail>
            </RadioRow>
          ) : null}
        </RadioRowGroup>
      </FieldGroup>
    )
  }
}
