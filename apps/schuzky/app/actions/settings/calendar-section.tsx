import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'
import { accountDomain } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { AccountView } from '@vednemesicnik/server-kit/app-account/account-card.ts'
import { DetailRowActions } from '@vednemesicnik/ui/public/detail-row-actions/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { NoticeCheck } from '@vednemesicnik/ui/public/notice-check/component.tsx'
import { SettingsAction } from '@vednemesicnik/ui/public/settings-action/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import type { Handle } from 'remix/component'

import type { AssociationCalendar } from '../../data/association-calendar.server.ts'
import { mailboxAddress } from '../../domain/app-accounts.ts'
import {
  calendarLead,
  NO_CALENDAR,
  pickNeedsAccountText,
} from '../../domain/association-calendar.ts'
import { routes } from '../../routes.ts'

/** The section's id, where the dialog leads back to. */
export const CALENDAR_ID = 'calendar'

const NAME_ID = 'calendar-name'

/** The picked calendar and, where Google is asked about it once the page stands, this load's mark. */
export type CalendarView = {
  /** New on every load that asks; `null` where nothing is asked. */
  checkLoad: string | null
  picked: AssociationCalendar | null
}

export type CalendarSectionProps = {
  account: Pick<AccountView, 'expectedEmail' | 'status'>
  calendar: CalendarView
}

/**
 * _Kalendář spolku_ (`16a`, `16h`): the calendar as it was last called. The page never waits for
 * Google: what has stopped working is asked once the page stands (`16j`). Without a connected
 * account no calendar can be listed, so the row has no button.
 */
export function CalendarSection(handle: Handle<CalendarSectionProps>) {
  return () => {
    let { account, calendar } = handle.props
    let { checkLoad, picked } = calendar
    let isConnected = account.status === 'connected'
    return (
      <DetailSection id={CALENDAR_ID} titleId="calendar-title">
        <DetailSectionTitle>Kalendář spolku</DetailSectionTitle>
        <AccessLead>
          {calendarLead(mailboxAddress(accountDomain(account.expectedEmail)))}
        </AccessLead>
        <DetailRows>
          <DetailRow>
            <DetailRowLabel>Kalendář</DetailRowLabel>
            <DetailRowValue>
              {picked === null ? (
                <span>
                  {NO_CALENDAR}
                  {isConnected ? null : ` ${pickNeedsAccountText(account.expectedEmail)}`}
                </span>
              ) : (
                <span id={NAME_ID}>{picked.name}</span>
              )}
            </DetailRowValue>
            {isConnected ? (
              <DetailRowActions>
                <SettingsAction
                  href={routes.settings.calendar.ask.href()}
                  thing="kalendář spolku"
                  variant={picked === null ? 'outline' : 'ghost'}
                >
                  {picked === null ? 'Vybrat' : 'Změnit'}
                </SettingsAction>
              </DetailRowActions>
            ) : null}
          </DetailRow>
        </DetailRows>
        {checkLoad === null ? null : (
          <NoticeCheck
            csrfToken={getCsrfToken(getContext())}
            href={routes.settings.calendar.check.href()}
            load={checkLoad}
            nameId={NAME_ID}
          />
        )}
      </DetailSection>
    )
  }
}
