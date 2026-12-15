import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import type { AssociationCalendar } from '../../data/association-calendar.server.ts'
import {
  CALENDAR_LEAD,
  NO_CALENDAR,
  pickNeedsAccountText,
} from '../../domain/association-calendar.ts'
import { routes } from '../../routes.ts'
import type { AccountView } from './accounts-section.tsx'
import { CalendarCheck } from './public/calendar-check.tsx'

/** The section's id, where the dialog leads back to. */
export const CALENDAR_ID = 'calendar'

const NAME_ID = 'calendar-name'

/** The picked calendar and, where Google is asked about it once the page stands, this load's mark. */
export type CalendarView = {
  /** New on every load that asks; `null` where nothing is asked. */
  checkLoad: string | null
  picked: AssociationCalendar | null
}

/* `16h`: what is set and where it is changed, framed as the proofreaders' address in Publikace. */
const rowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  borderTop: '1px solid var(--border)',
  display: 'flex',
  fontSize: '14px',
  gap: '12px',
  justifyContent: 'space-between',
  lineHeight: 1.5,
  padding: '12px 0',
})

const textStyle = css({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  overflowWrap: 'anywhere',
})

const labelStyle = css({ color: 'var(--text-secondary)' })

export type CalendarSectionProps = {
  account: Pick<AccountView, 'expectedEmail' | 'status'>
  calendar: CalendarView
  /** Lays the section out among the page's others. */
  mix?: Props<'section'>['mix']
}

/**
 * _Kalendář spolku_ (`16a`, `16h`): the calendar as it was last called. The page never waits for
 * Google: what has stopped working is asked once the page stands (`16j`). Without a connected
 * account no calendar can be listed, so the row has no button.
 */
export function CalendarSection(handle: Handle<CalendarSectionProps>) {
  return () => {
    let { account, calendar, mix } = handle.props
    let { checkLoad, picked } = calendar
    let isConnected = account.status === 'connected'
    return (
      <DetailSection id={CALENDAR_ID} mix={mix} titleId="calendar-title">
        <DetailSectionTitle>Kalendář spolku</DetailSectionTitle>
        <AccessLead>{CALENDAR_LEAD}</AccessLead>
        <div mix={rowStyle}>
          <span mix={textStyle}>
            <span mix={labelStyle}>Kalendář</span>
            {picked === null ? (
              <span>
                {NO_CALENDAR}
                {isConnected ? null : ` ${pickNeedsAccountText(account.expectedEmail)}`}
              </span>
            ) : (
              <span id={NAME_ID}>{picked.name}</span>
            )}
          </span>
          {/* A whole page (`data-rmx-document`), since `autofocus` in the dialog only takes effect
              when a document loads. */}
          {isConnected ? (
            <ButtonLink
              data-rmx-document
              href={routes.settings.calendar.ask.href()}
              size="sm"
              variant={picked === null ? 'outline' : 'ghost'}
            >
              {picked === null ? 'Vybrat' : 'Změnit'}
              <span class="vdm-sr-only"> kalendář spolku</span>
            </ButtonLink>
          ) : null}
        </div>
        {checkLoad === null ? null : (
          <CalendarCheck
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
