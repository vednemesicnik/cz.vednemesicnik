import type { Handle } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { DetailHeader } from '@vednemesicnik/ui/public/detail-header/component.tsx'
import { DetailHeaderAbout } from '@vednemesicnik/ui/public/detail-header-about/component.tsx'
import { History } from '@vednemesicnik/ui/public/history/component.tsx'
import { HistoryItem } from '@vednemesicnik/ui/public/history-item/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Admission } from '../../../data/admissions.server.ts'
import type { StoredMembership, StoredScan } from '../../../data/memberships.server.ts'
import type { RequestEvent, VerifiedRequest } from '../../../data/requests.server.ts'
import type { AdmissionForm } from '../../../domain/admission-form.ts'
import { admissionDeadline } from '../../../domain/admission-deadline.ts'
import { isMinorOn } from '../../../domain/age.ts'
import { dialledNumber } from '../../../domain/phone-number.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import { calendarDate, calendarDay, historyTime, pragueDate } from '../../../domain/time.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Fact } from '../../../ui/fact/component.tsx'
import { MEMBERSHIP_FAILED_MAIL_TEXT } from '../../../ui/failed-mail-text.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import {
  boxStyle,
  columnStyle,
  factsStyle,
  historyBoxStyle,
} from '../../../ui/request-detail-style.ts'
import { Document } from '../../document.tsx'
import { UnsentCallout } from '../requests/unsent-callout.tsx'
import { AdmissionBox } from './admission-box.tsx'
import { AdmitDialog } from './admit-dialog.tsx'
import { CloseDialog } from './close-dialog.tsx'
import { decisionDays } from './decision-days.ts'
import { DecisionBox } from './decision-box.tsx'
import { DeclarationSection } from './declaration-section.tsx'
import { FinishDialog } from './finish-dialog.tsx'
import type { Readiness } from './pages.tsx'
import { UnfinishedCallout } from './unfinished-callout.tsx'
import { type OpenedRequest, type QueueView, wayBackHref } from '../requests/queue-view.ts'

/** A dialog standing over the page at its own address (`23e`, `23h`, `23i`). */
export type MembershipDialog =
  | { form: AdmissionForm; isRefused: boolean; kind: 'admit' }
  | { kind: 'close' }
  | { kind: 'finish' }

export type MembershipRequestPageProps = {
  /** The admission somebody began to record, or `null` while nobody did. */
  admission: Admission | null
  dialog?: MembershipDialog
  frame: AdminFrame
  history: readonly RequestEvent[]
  membership: StoredMembership
  readiness: Readiness
  request: VerifiedRequest
  scan: StoredScan
  /** The members' sheet, or `null` where the deployment has none. */
  sheetHref: string | null
  toast?: PageToast
  /** Where the person opened the request, or `null` from an e-mail or Portál. */
  view: QueueView | null
}

function eventText(event: RequestEvent): string | null {
  switch (event.kind) {
    case 'corrected':
    case 'declined':
      /* An application is corrected before it is sent, and never declined. */
      return null
    case 'done':
      return tied`Přijetí zapsáno do tabulky členů`
    case 'mail_failed':
      return MEMBERSHIP_FAILED_MAIL_TEXT[event.mail]
    case 'refused':
      return tied`Google zápis přijetí odmítl`
    case 'unconfirmed':
      return tied`Google zápis přijetí nepotvrdil`
  }
}

/** What became of the admission, over the details, while something is left to do (`23g`, `23h`). */
function AdmissionStatus(
  handle: Handle<{
    admission: Admission
    readiness: Readiness
    opened: OpenedRequest
    sheetHref: string | null
  }>,
) {
  return () => {
    let { admission, readiness, opened, sheetHref } = handle.props
    return (
      <>
        {admission.rowWrittenAt === null ? (
          <UnfinishedCallout admission={admission} isReady={readiness.isReady} />
        ) : (
          <UnsentCallout
            opened={opened}
            text={tied`Přijetí je zapsané v tabulce členů.`}
            title={tied`E-mail o přijetí do spolku se nepodařilo odeslat`}
          />
        )}
        <AdmissionBox
          admission={admission}
          readiness={readiness}
          opened={opened}
          sheetHref={sheetHref}
        />
      </>
    )
  }
}

/**
 * `23b`: one application for membership, its details in the declaration's own order so that the two
 * can be compared line by line, then the signed declaration, how the application may end and the
 * history. Once an admission was begun, what is left of it stands first.
 */
export function MembershipRequestPage(handle: Handle<MembershipRequestPageProps>) {
  return () => {
    let { admission, dialog, frame, history, membership, readiness, request } = handle.props
    let { scan, sheetHref, toast, view } = handle.props
    let { address, addressVerifiedAt, applicationCode, birthDate, phone } = membership
    let { contactEmail, id, verifiedAt: sentAt } = request
    let { id: kind, queueLabel } = MEMBERSHIP_KIND
    let opened = { id, view }
    let name = `${request.firstName} ${request.lastName}`
    let sentOn = Temporal.PlainDate.from(pragueDate(sentAt))
    let isMinor = isMinorOn(birthDate, sentOn)
    let admittedAt = admission?.rowWrittenAt ?? null

    return (
      <Document title={name}>
        <Layout
          active={{ queue: kind }}
          frame={frame}
          isInert={dialog !== undefined}
          title={queueLabel}
          toast={toast}
        >
          <div mix={columnStyle}>
            <ParentLink href={wayBackHref(opened, { kind, state: 'waiting' })}>
              {queueLabel}
            </ParentLink>
            <DetailHeader>
              <DetailHeaderAbout>
                <PageTitle>{name}</PageTitle>
                <StatusTag
                  detail={`od ${calendarDate(admittedAt ?? sentAt)}`}
                  tone={admittedAt === null ? 'waiting' : 'done'}
                >
                  {admittedAt === null ? 'Čeká' : 'Přijato'}
                </StatusTag>
              </DetailHeaderAbout>
            </DetailHeader>
            {frame.isUnsure ? (
              <MembershipUnsure about="queues" retryHref={frame.retryHref} />
            ) : null}
            {admission === null ? null : (
              <AdmissionStatus
                admission={admission}
                readiness={readiness}
                opened={opened}
                sheetHref={sheetHref}
              />
            )}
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
            {admission === null ? (
              <DecisionBox
                deadline={admissionDeadline(sentAt)}
                readiness={readiness}
                opened={opened}
              />
            ) : null}
            <div mix={boxStyle}>
              <div mix={historyBoxStyle}>
                <History label="Historie přihlášky">
                  {history.map((event) => (
                    <HistoryItem
                      key={event.id}
                      time={historyTime(event.at)}
                      who={
                        event.kind === 'mail_failed'
                          ? undefined
                          : (event.administrator ?? undefined)
                      }
                    >
                      {eventText(event)}
                    </HistoryItem>
                  ))}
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
        {dialog?.kind === 'close' ? <CloseDialog name={name} opened={opened} /> : null}
        {dialog?.kind === 'finish' ? <FinishDialog name={name} opened={opened} /> : null}
        {dialog?.kind === 'admit' ? (
          <AdmitDialog
            applicant={{ email: contactEmail, name }}
            days={decisionDays(sentAt)}
            form={dialog.form}
            isRefused={dialog.isRefused}
            opened={opened}
          />
        ) : null}
      </Document>
    )
  }
}
