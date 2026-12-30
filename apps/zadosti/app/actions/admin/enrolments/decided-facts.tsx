import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Decision } from '../../../data/requests.server.ts'
import type { Acceptance } from '../../../domain/roster.ts'
import { MomentBy } from '../../../ui/moment-by/component.tsx'
import { Fact } from '../../../ui/fact/component.tsx'
import { boxStyle, factsStyle } from '../../../ui/request-detail-style.ts'
import {
  CHOSEN_ROLES_LABEL,
  chosenRoles,
  OPEN_ROSTER_LABEL,
  OUTCOME_LABELS,
  ROSTER_LABEL,
  ROSTER_NAME_LABEL,
} from './roster-words.ts'

export type DecidedFactsProps = {
  /** What the acceptance wrote; `null` for an enrolment that was refused. */
  acceptance: Acceptance | null
  /** The enrolment's own name, which the roster's may differ from. */
  applicantName: string
  decision: Decision
  /** Publikace's roster, or `null` where no roster is set. */
  rosterHref: string | null
}

/* The reason as the applicant got it, with its line breaks. */
const reasonStyle = css({ whiteSpace: 'pre-line' })

/** How the enrolment ended (`22g`, `22h`): what the acceptance wrote then, not the roster now. */
export function DecidedFacts(handle: Handle<DecidedFactsProps>) {
  return () => {
    let { acceptance, applicantName, decision, rosterHref } = handle.props
    return (
      <section aria-label="Rozhodnutí" mix={boxStyle}>
        <dl mix={factsStyle}>
          {acceptance === null ? null : (
            <>
              <Fact label={CHOSEN_ROLES_LABEL}>{chosenRoles(acceptance.roles)}</Fact>
              <Fact label={ROSTER_LABEL}>
                {OUTCOME_LABELS[acceptance.outcome]}
                {rosterHref === null ? null : (
                  <>
                    <br />
                    <Link href={rosterHref} rel="noopener" target="_blank">
                      {OPEN_ROSTER_LABEL}
                      <NewTabMark />
                    </Link>
                  </>
                )}
              </Fact>
              {acceptance.name === applicantName ? null : (
                <Fact label={ROSTER_NAME_LABEL}>{acceptance.name}</Fact>
              )}
            </>
          )}
          {decision.kind === 'declined' ? (
            <Fact label={tied`Důvod nepřijetí`}>
              <span mix={reasonStyle}>{decision.reason}</span>
            </Fact>
          ) : null}
          <Fact label="Vyřízeno">
            <MomentBy at={decision.at} by={decision.by} />
          </Fact>
        </dl>
      </section>
    )
  }
}
