import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { DetailHeader } from '@vednemesicnik/ui/public/detail-header/component.tsx'
import { History } from '@vednemesicnik/ui/public/history/component.tsx'
import { HistoryItem } from '@vednemesicnik/ui/public/history-item/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { StoredMembership, StoredScan } from '../../../data/memberships.server.ts'
import type { RequestEvent, VerifiedRequest } from '../../../data/requests.server.ts'
import { admissionDeadline } from '../../../domain/admission-deadline.ts'
import { isMinorOn } from '../../../domain/age.ts'
import { dialledNumber } from '../../../domain/phone-number.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import { calendarDate, calendarDay, historyTime, pragueDate } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Fact } from '../../../ui/fact/component.tsx'
import { MEMBERSHIP_FAILED_MAIL_TEXT } from '../../../ui/failed-mail-text.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import {
  actionsStyle,
  boxStyle,
  columnStyle,
  endSlotStyle,
  factsStyle,
  historyBoxStyle,
} from '../../../ui/request-detail-style.ts'
import { Document } from '../../document.tsx'
import { listHref } from '../requests/list-href.ts'
import { CloseDialog } from './close-dialog.tsx'
import { DeclarationSection } from './declaration-section.tsx'

/** A dialog standing over the page at its own address: _Uzavřít bez přijetí_ (`23i`). */
export type MembershipDialog = 'close'

export type MembershipRequestPageProps = {
  dialog?: MembershipDialog
  frame: AdminFrame
  history: readonly RequestEvent[]
  membership: StoredMembership
  request: VerifiedRequest
  scan: StoredScan
}

/* `.lead2` in `23-Prihlasky-spolek.dc.html`. */
const decisionStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '14px',
  lineHeight: 1.55,
  margin: 0,
  padding: '16px 20px',
  textWrap: 'pretty',
})

/**
 * `23b`: one application for membership, its details in the declaration's own order so that the two
 * can be compared line by line, then the signed declaration, how the application may end and the
 * history.
 */
export function MembershipRequestPage(handle: Handle<MembershipRequestPageProps>) {
  return () => {
    let { dialog, frame, history, membership, request, scan } = handle.props
    let { address, addressVerifiedAt, applicationCode, birthDate, phone } = membership
    let { contactEmail, id, verifiedAt: sentAt } = request
    let { id: kind, queueLabel } = MEMBERSHIP_KIND
    let name = `${request.firstName} ${request.lastName}`
    let sentOn = Temporal.PlainDate.from(pragueDate(sentAt))
    let isMinor = isMinorOn(birthDate, sentOn)
    let deadline = calendarDay(admissionDeadline(sentAt))

    return (
      <Document title={name}>
        <Layout
          active={{ queue: kind }}
          frame={frame}
          isInert={dialog !== undefined}
          title={queueLabel}
        >
          <div mix={columnStyle}>
            <ParentLink href={listHref({ kind, state: 'waiting' })}>{queueLabel}</ParentLink>
            <DetailHeader>
              <PageTitle>{name}</PageTitle>
              <StatusTag detail={`od ${calendarDate(sentAt)}`} tone="waiting">
                Čeká
              </StatusTag>
            </DetailHeader>
            {frame.isUnsure ? (
              <MembershipUnsure about="queues" retryHref={frame.retryHref} />
            ) : null}
            <section aria-label="Údaje přihlášky" mix={boxStyle}>
              <dl mix={factsStyle}>
                <Fact label="Datum narození">
                  {calendarDay(Temporal.PlainDate.from(birthDate))}
                  {isMinor ? (
                    <>
                      {' · '}
                      <strong>{tied`v den odeslání mladší 18 let`}</strong>
                    </>
                  ) : null}
                </Fact>
                <Fact label="Adresa trvalého bydliště">{address}</Fact>
                <Fact label="Kontaktní e-mail">
                  <CopyButton
                    href={`mailto:${contactEmail}`}
                    shown={contactEmail}
                    value={contactEmail}
                  />
                </Fact>
                {phone === '' ? null : (
                  <Fact label="Telefon">
                    <CopyButton href={`tel:${dialledNumber(phone)}`} shown={phone} value={phone} />
                  </Fact>
                )}
                <Fact label="Kód přihlášky">{applicationCode}</Fact>
              </dl>
            </section>
            <DeclarationSection isMinor={isMinor} requestId={id} scan={scan} />
            <div mix={boxStyle}>
              <p mix={decisionStyle}>
                {tied`O přijetí rozhoduje spolek. Když do ${deadline} nebude přijetí zapsané, přihláška se i s prohlášením smaže.`}
              </p>
              <div mix={actionsStyle}>
                <span mix={endSlotStyle}>
                  <ButtonLink href={routes.admin.memberships.askClose.href({ id })} variant="ghost">
                    {tied`Uzavřít bez přijetí`}
                  </ButtonLink>
                </span>
              </div>
            </div>
            <div mix={boxStyle}>
              <div mix={historyBoxStyle}>
                <History label="Historie přihlášky">
                  {history.map((event) =>
                    event.kind === 'mail_failed' ? (
                      <HistoryItem key={event.id} time={historyTime(event.at)}>
                        {MEMBERSHIP_FAILED_MAIL_TEXT[event.mail]}
                      </HistoryItem>
                    ) : null,
                  )}
                  <HistoryItem time={historyTime(sentAt)}>
                    {tied`Přihláška odeslána s prohlášením`}
                  </HistoryItem>
                  {addressVerifiedAt === null ? null : (
                    <HistoryItem time={historyTime(addressVerifiedAt)}>
                      Kontaktní e-mail ověřen kódem
                    </HistoryItem>
                  )}
                </History>
              </div>
            </div>
          </div>
        </Layout>
        {dialog === 'close' ? <CloseDialog name={name} requestId={id} /> : null}
      </Document>
    )
  }
}
