import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { calendarDay } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import {
  actionsStyle,
  boxStyle,
  endSlotStyle,
  leadStyle,
  stackedStyle,
} from '../../../ui/request-detail-style.ts'
import { AccountNeeded } from './account-needed.tsx'
import { calloutSlotStyle, stackedEndStyle } from './decision-styles.ts'
import type { Readiness } from './pages.tsx'

export type DecisionBoxProps = {
  /** The last day an admission can be recorded. */
  deadline: Temporal.PlainDate
  readiness: Readiness
  requestId: string
}

/**
 * How a waiting application ends (`23b`): recorded after the general assembly, or closed. Without
 * the app's account only the closing is left (`23f`).
 */
export function DecisionBox(handle: Handle<DecisionBoxProps>) {
  return () => {
    let { deadline, readiness, requestId } = handle.props
    let { askAdmit, askClose } = routes.admin.memberships
    return (
      <section aria-label="Rozhodnutí" mix={boxStyle}>
        <p mix={leadStyle}>
          {tied`Přijetí zapište po valném shromáždění, nejpozději ${calendarDay(deadline)}. Jinak se přihláška i s prohlášením smaže.`}
        </p>
        {readiness.isReady ? null : (
          <div mix={calloutSlotStyle}>
            <AccountNeeded administrator={readiness.administrator} isFinishing={false} />
          </div>
        )}
        <div mix={[actionsStyle, stackedStyle]}>
          {readiness.isReady ? (
            <ButtonLink href={askAdmit.href({ id: requestId })}>{tied`Zapsat přijetí`}</ButtonLink>
          ) : null}
          <span mix={[endSlotStyle, stackedEndStyle]}>
            <ButtonLink href={askClose.href({ id: requestId })} variant="ghost">
              {tied`Uzavřít bez přijetí`}
            </ButtonLink>
          </span>
        </div>
      </section>
    )
  }
}
