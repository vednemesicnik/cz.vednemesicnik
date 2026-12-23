import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { DetailList } from '@vednemesicnik/ui/public/detail-list/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { RosterPerson } from '../../../domain/roster.ts'
import { OtherEmails } from './other-emails.tsx'
import {
  currentRoles,
  OPEN_ROSTER_LABEL,
  ROSTER_NAME_LABEL,
  standingText,
  whereaboutsText,
} from './roster-words.ts'

export type OtherNameFactsProps = {
  applicant: { email: string; name: string }
  /** Whether the focus goes to the warning, above both names. */
  isFocused: boolean
  /** Those of the applicant's name, who do not have the address. */
  namesakes: readonly RosterPerson[]
  /** Whoever has the applicant's address, under another name. */
  owner: RosterPerson
  /** Publikace's roster, or `null` where no roster is set. */
  rosterHref: string | null
}

/* `.given--facts` in `22-Prihlasky.dc.html`. */
const frameStyle = css({
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  overflowWrap: 'anywhere',
  padding: '12px 14px',
  '& dl': { fontSize: '14px' },
  '& dd': { color: 'var(--text-secondary)' },
  '& b': { color: 'var(--text-primary)', fontWeight: 600 },
})

/** What tells the person from others: where they stand, their roles and their other addresses. */
function PersonLines(
  handle: Handle<{ applicantEmail: string; person: RosterPerson; standing: string }>,
) {
  return () => {
    let { applicantEmail, person, standing } = handle.props
    let otherEmails = person.emails.filter((email) => email !== applicantEmail)
    return (
      <>
        <br />
        {standing}
        <br />
        {currentRoles(person)}
        {person.emails.length === 0 ? (
          <>
            <br />
            {tied`bez e-mailu`}
          </>
        ) : null}
        {otherEmails.length === 0 ? null : (
          <>
            <br />
            <OtherEmails emails={otherEmails} />
          </>
        )}
      </>
    )
  }
}

/**
 * That the enrolment's address belongs to somebody of another name, who is then the only one it
 * can be accepted as (`22n`): both names to compare, what the acceptance does, and what to do when
 * the applicant is somebody else. A namesake is shown as the best sign of that, never offered.
 */
export function OtherNameFacts(handle: Handle<OtherNameFactsProps>) {
  return () => {
    let { applicant, isFocused, namesakes, owner, rosterHref } = handle.props
    return (
      <>
        <div autofocus={isFocused ? true : undefined} tabIndex={-1}>
          <Callout tone="warning">
            <CalloutTitle>{tied`Stejný e-mail, jiné jméno`}</CalloutTitle>
            {tied`V soupisce redakce je e-mail z přihlášky u jiného jména. Ověřte, jestli jde o stejného člověka.`}
          </Callout>
        </div>
        <div mix={frameStyle}>
          <DetailList>
            <dt>{tied`Jméno v přihlášce`}</dt>
            <dd>
              <b>{applicant.name}</b>
            </dd>
            <dt>{ROSTER_NAME_LABEL}</dt>
            <dd>
              <b>{owner.name}</b>
              <PersonLines
                applicantEmail={applicant.email}
                person={owner}
                standing={standingText(owner)}
              />
            </dd>
            {namesakes.length === 0 ? null : (
              <>
                <dt>{tied`Stejné jméno jako v přihlášce, bez tohoto e-mailu`}</dt>
                {namesakes.map((person) => (
                  <dd key={person.id}>
                    {person.name}
                    <PersonLines
                      applicantEmail={applicant.email}
                      person={person}
                      standing={whereaboutsText(person)}
                    />
                  </dd>
                ))}
              </>
            )}
          </DetailList>
        </div>
        <DialogText>
          {tied`Přijmete člověka, který je v soupisce pod jménem ${owner.name}. Nový záznam nevznikne a na webu bude toto jméno, které můžete změnit v Publikaci.`}
        </DialogText>
        <DialogText>
          {tied`Pokud jde o dva různé lidi, zvolte Zrušit. V Publikaci odeberte adresu tomu, kdo ji má v soupisce. Pak se vraťte k přihlášce a znovu zvolte Přijmout do redakce.`}
          {rosterHref === null ? null : (
            <>
              <br />
              <Link href={rosterHref} rel="noopener" target="_blank">
                {OPEN_ROSTER_LABEL}
                <NewTabMark />
              </Link>
            </>
          )}
        </DialogText>
      </>
    )
  }
}
