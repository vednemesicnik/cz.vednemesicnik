import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { DetailHeader } from '@vednemesicnik/ui/public/detail-header/component.tsx'
import { DetailHeaderAbout } from '@vednemesicnik/ui/public/detail-header-about/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { History } from '@vednemesicnik/ui/public/history/component.tsx'
import { HistoryItem } from '@vednemesicnik/ui/public/history-item/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { RequestEvent, VerifiedRequest } from '../../../data/requests.server.ts'
import { shownBirthDate } from '../../../domain/birth-date.ts'
import type { DeclineForm } from '../../../domain/decision-form.ts'
import type { Donation, Donor } from '../../../domain/donation-form.ts'
import { DONOR_TYPE_LABELS, donorAddress, donorName } from '../../../domain/donation-words.ts'
import { shownBankAccount } from '../../../domain/public/bank-account.ts'
import { DONATION_KIND } from '../../../domain/request-kinds.ts'
import { calendarDate, historyTime } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Fact } from '../../../ui/fact/component.tsx'
import { FAILED_MAIL_TEXT } from '../../../ui/failed-mail-text.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import {
  actionsStyle,
  boxStyle,
  columnStyle,
  endSlotStyle,
  factsStyle,
  historyBoxStyle,
  messageStyle,
  stepsStyle,
} from '../../../ui/request-detail-style.ts'
import { Document } from '../../document.tsx'
import { RequestStatus } from '../requests/request-status.tsx'
import { EndDialog } from './end-dialog.tsx'
import { SentDialog } from './sent-dialog.tsx'
import {
  type OpenedRequest,
  type QueueView,
  requestHref,
  wayBackHref,
} from '../requests/queue-view.ts'

/** A dialog standing over the page at its own address. */
export type DonationDialog =
  /** _Označit jako odeslané_ (`21c`), a confirmation with no field. */
  | { kind: 'sent' }
  /** _Ukončit bez potvrzení_ (`21d`). */
  | { form: DeclineForm; isUnsent: boolean; kind: 'end' }

export type DonationRequestPageProps = {
  dialog?: DonationDialog
  donation: Donation
  frame: AdminFrame
  history: readonly RequestEvent[]
  /** The mailbox the confirmation is sent from. */
  mailbox: string
  request: VerifiedRequest
  /** Where the person opened the request, or `null` from an e-mail or Portál. */
  view: QueueView | null
}

const accountsStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
})

const boxTitleStyle = css({ padding: '14px 20px 0' })

/** A framed group of facts with its heading: what the bank is searched by, or what is copied. */
function Facts(handle: Handle<{ children?: RemixNode; id: string; title: string }>) {
  return () => {
    let { children, id, title } = handle.props
    return (
      <section aria-labelledby={id} mix={boxStyle}>
        <DetailSectionTitle id={id} mix={boxTitleStyle}>
          {title}
        </DetailSectionTitle>
        <dl mix={factsStyle}>{children}</dl>
      </section>
    )
  }
}

/* The confirmation has the donor's name in one place, so it is copied whole. */
function donorFacts(donor: Donor): RemixNode {
  let name = donorName(donor)
  return (
    <>
      {/* The tile's label within a sentence's case: _fyzická osoba_. */}
      <Fact label="Typ dárce">{DONOR_TYPE_LABELS[donor.type].toLowerCase()}</Fact>
      <Fact label={donor.type === 'company' ? 'Název' : 'Jméno'}>
        <CopyButton shown={name} value={name} />
      </Fact>
      {donor.type === 'person' ? (
        <Fact label="Datum narození">
          <CopyButton
            shown={shownBirthDate(donor.birthDate)}
            value={shownBirthDate(donor.birthDate)}
          />
        </Fact>
      ) : (
        <Fact label="IČO">
          <CopyButton shown={donor.companyNumber} value={donor.companyNumber} />
        </Fact>
      )}
    </>
  )
}

/** The three steps in the order they are taken, two of them outside the app (`21b`). */
function Steps(handle: Handle<{ contactEmail: string; mailbox: string; opened: OpenedRequest }>) {
  return () => {
    let { contactEmail, mailbox, opened } = handle.props
    return (
      <section aria-label="Postup" mix={boxStyle}>
        <ol mix={stepsStyle}>
          <li>
            <b>{tied`Najděte dar v bance`}</b> {tied`podle roku a účtů.`}
          </li>
          <li>
            <b>{tied`Vyplňte potvrzení a pošlete ho`}</b> {tied`ze schránky `}
            <EmailAddress email={mailbox} />
            {tied` na `}
            <EmailAddress email={contactEmail} />.
          </li>
          <li>
            <b>{tied`Označte potvrzení jako odeslané.`}</b>{' '}
            {tied`Žádost se tím smaže se všemi údaji.`}
          </li>
        </ol>
        <div mix={actionsStyle}>
          <ButtonLink href={requestHref(opened, routes.admin.donations.askSent)}>
            {tied`Označit jako odeslané`}
          </ButtonLink>
          <span mix={endSlotStyle}>
            <ButtonLink href={requestHref(opened, routes.admin.donations.askEnd)} variant="ghost">
              {tied`Ukončit bez potvrzení`}
            </ButtonLink>
          </span>
        </div>
      </section>
    )
  }
}

/**
 * `21b`, `21f`: one donation request in the order of the work: what the donation is found by, what
 * goes into the confirmation, each value with its own _Kopírovat_, and the steps that end with
 * the request deleted. The data is not corrected here: whoever finds a mistake agrees with the
 * donor by e-mail and writes the right value into the confirmation.
 */
export function DonationRequestPage(handle: Handle<DonationRequestPageProps>) {
  return () => {
    let { dialog, donation, frame, history, mailbox, request, view } = handle.props
    let { accounts, donor, year } = donation
    let { contactEmail, id, message, verifiedAt } = request
    let { id: kind, queueLabel } = DONATION_KIND
    let opened = { id, view }
    let name = donorName(donor)
    let address = donorAddress(donation)

    return (
      <Document title={name}>
        <Layout
          active={{ queue: kind }}
          frame={frame}
          isInert={dialog !== undefined}
          title={queueLabel}
        >
          <div mix={columnStyle}>
            <ParentLink href={wayBackHref(opened, { kind, state: 'waiting' })}>
              {queueLabel}
            </ParentLink>
            <DetailHeader>
              <DetailHeaderAbout>
                <PageTitle>{name}</PageTitle>
                <RequestStatus detail={`od ${calendarDate(verifiedAt)}`} state="waiting" />
              </DetailHeaderAbout>
            </DetailHeader>
            {frame.isUnsure ? (
              <MembershipUnsure about="queues" retryHref={frame.retryHref} />
            ) : null}
            <Facts id="donation-facts" title="Dar">
              <Fact label="Rok daru">{String(year)}</Fact>
              <Fact label={accounts.length === 1 ? 'Číslo účtu' : 'Čísla účtů'}>
                <div mix={accountsStyle}>
                  {accounts.map((account) => (
                    <CopyButton key={account} shown={shownBankAccount(account)} value={account} />
                  ))}
                </div>
              </Fact>
              {message === '' ? null : (
                <Fact label="Doplňující informace">
                  <span mix={messageStyle}>{message}</span>
                </Fact>
              )}
            </Facts>
            <Facts id="confirmation-facts" title={tied`Údaje do potvrzení`}>
              {donorFacts(donor)}
              <Fact label="Adresa">
                <CopyButton shown={address} value={address} />
              </Fact>
              <Fact label="Kontaktní e-mail">
                <CopyButton shown={contactEmail} value={contactEmail} />
              </Fact>
            </Facts>
            <Steps contactEmail={contactEmail} mailbox={mailbox} opened={opened} />
            <div mix={boxStyle}>
              <div mix={historyBoxStyle}>
                <History label="Historie žádosti">
                  {history.map((event) =>
                    event.kind === 'mail_failed' ? (
                      <HistoryItem key={event.id} time={historyTime(event.at)}>
                        {FAILED_MAIL_TEXT[event.mail]}
                      </HistoryItem>
                    ) : null,
                  )}
                  <HistoryItem time={historyTime(verifiedAt)}>
                    Kontaktní e-mail ověřen kódem
                  </HistoryItem>
                </History>
              </div>
            </div>
          </div>
        </Layout>
        {dialog?.kind === 'sent' ? (
          <SentDialog contactEmail={contactEmail} opened={opened} year={year} />
        ) : null}
        {dialog?.kind === 'end' ? (
          <EndDialog
            contactEmail={contactEmail}
            form={dialog.form}
            isUnsent={dialog.isUnsent}
            mailbox={mailbox}
            opened={opened}
          />
        ) : null}
      </Document>
    )
  }
}
