import type { Handle } from 'remix/component'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { RadioRowDetail } from '@vednemesicnik/ui/public/radio-row-detail/component.tsx'
import { RadioRowGroup } from '@vednemesicnik/ui/public/radio-row-group/component.tsx'
import { RadioRow } from '@vednemesicnik/ui/public/radio-row/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { ACCEPT_FIELDS, NEW_PERSON } from '../../../domain/acceptance-form.ts'
import type { RosterPerson } from '../../../domain/roster.ts'
import { OtherEmails } from './other-emails.tsx'
import { currentRoles, standingText } from './roster-words.ts'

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
  /** Those of the applicant's name, none of whom has the address. */
  people: readonly RosterPerson[]
}

/**
 * Which namesake on the roster is accepted (`22e`), or a new person, who stands last. Nobody is
 * chosen ahead: a mistake would publish somebody else's name and cannot be taken back.
 */
export function PersonChoice(handle: Handle<PersonChoiceProps>) {
  return () => {
    let { applicantEmail, applicantName, choice, isFocused, isMissing, offered, people } =
      handle.props
    return (
      <FieldGroup
        error={isMissing ? tied`Vyberte, koho přijímáte.` : undefined}
        hint={tied`Vybranému člověku ze soupisky přibude e-mail z přihlášky a ty z vybraných rolí, které ještě nemá. Jméno v soupisce se nezmění a do hodiny bude na webu.`}
        id="accepted-person"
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
                <RadioRowDetail>{standingText(person)}</RadioRowDetail>
                <RadioRowDetail>{currentRoles(person)}</RadioRowDetail>
                {otherEmails.length === 0 ? null : (
                  <RadioRowDetail>
                    <OtherEmails emails={otherEmails} />
                  </RadioRowDetail>
                )}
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
