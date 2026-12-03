import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Dialog } from '@vednemesicnik/ui/dialog/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/dialog-title/component.tsx'
import { PHONE } from '@vednemesicnik/ui/page-column.ts'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { keepOneLetterWords, tied } from '@vednemesicnik/ui/public/typography.ts'

import type { FailedMail, RequestEvent, VerifiedRequest } from '../../../data/requests.server.ts'
import { NO_PROPOSED_ADDRESS } from '../../../domain/address.ts'
import { entrySourceOrigin } from '../../../domain/entry-sources.ts'
import {
  NAME_MAX_LENGTH,
  type NameForm,
  type NameProblem,
  REQUEST_KIND_LABELS,
} from '../../../domain/request-form.ts'
import { calendarDate, clockTime } from '../../../domain/time.ts'
import type { SignedInAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { DETAIL_COLUMN } from '../../../ui/detail-column.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { Document } from '../../document.tsx'
import { RequestStatus } from './request-status.tsx'

export type RequestPageProps = {
  administrator: SignedInAdministrator
  history: readonly RequestEvent[]
  /** _Opravit jméno_ standing over the page (`20k`), with what was typed and what is wrong. */
  nameForm?: NameForm
  request: VerifiedRequest
  /** The report the previous request left: _Jméno je opravené._ (`20l`). */
  toast?: string
  waiting: number
}

/* Google's Admin console, where the administrator creates the user (decision 2). */
const ADMIN_CONSOLE_URL = 'https://admin.google.com/ac/users'

const columnStyle = css(DETAIL_COLUMN)

/* `.bar` in `navrh.css`: the name and its state on one line, wrapping on a phone. */
const barStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  justifyContent: 'space-between',
})

const titleStyle = css({ margin: 0, minWidth: 0, overflowWrap: 'anywhere' })

/* `.box` in `navrh.css`. */
const boxStyle = css({
  background: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
})

/* `.facts`: the label and its value, the label over the value on a phone. */
const factsStyle = css({
  display: 'grid',
  fontSize: '14px',
  gap: '10px 20px',
  gridTemplateColumns: '180px minmax(0, 1fr)',
  margin: 0,
  padding: '16px 20px',
  '& dt': { color: 'var(--text-secondary)' },
  '& dd': { margin: 0, minWidth: 0, overflowWrap: 'anywhere' },
  [PHONE]: {
    gap: '2px',
    gridTemplateColumns: 'minmax(0, 1fr)',
    '& dd + dt': { marginTop: '10px' },
  },
})

const metaStyle = css({ color: 'var(--text-secondary)', fontSize: '13px' })

const messageStyle = css({ whiteSpace: 'pre-wrap' })

const correctStyle = css({ display: 'flex', justifyContent: 'flex-end', padding: '0 20px 14px' })

/* `.steps` and `.acts` of `20-Sprava.dc.html`. */
const stepsStyle = css({
  color: 'var(--text-secondary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: '14px',
  gap: '8px',
  lineHeight: 1.55,
  margin: 0,
  padding: '16px 20px 16px 40px',
  '& b': { color: 'var(--text-primary)', fontWeight: 600 },
})

const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  padding: '0 20px 20px',
})

const historyBoxStyle = css({ padding: '10px 20px' })

/** `30. 11. 2026, 21:14`, the history's time (`20l`). */
function historyTime(instant: Temporal.Instant): string {
  return `${calendarDate(instant)}, ${clockTime(instant)}`
}

/* The e-mail a `mail_failed` row names: the notice to the administrator, or one to the applicant. */
const MAIL_FAILED: Record<FailedMail, string> = {
  declined: 'Nepodařilo se odeslat e-mail o zamítnutí žádosti',
  done: 'Nepodařilo se odeslat e-mail o založení účtu',
  notice: 'Nepodařilo se odeslat upozornění na žádost',
}

function eventText(event: RequestEvent): string {
  switch (event.kind) {
    case 'corrected':
      return 'Opraveno jméno'
    case 'done':
      return 'Žádost označena jako založená'
    case 'declined':
      return 'Zamítnuto'
    case 'mail_failed':
      return MAIL_FAILED[event.mail]
  }
}

/** Who decided and when, in place of the steps once the request no longer waits (`20c`). */
function decidedText(decision: NonNullable<VerifiedRequest['decision']>): string {
  let { at, by } = decision
  return by === null
    ? tied`Vyřízeno ${calendarDate(at)} v ${clockTime(at)}`
    : tied`Vyřízeno ${calendarDate(at)} v ${clockTime(at)} · ${by}`
}

function nameProblemText(field: 'firstName' | 'lastName', problem: NameProblem): string {
  if (problem === 'missing') return field === 'firstName' ? 'Napište jméno.' : 'Napište příjmení.'
  return field === 'firstName'
    ? `Zkraťte jméno na nejvýš ${NAME_MAX_LENGTH} znaků.`
    : `Zkraťte příjmení na nejvýš ${NAME_MAX_LENGTH} znaků.`
}

/** One fact of the request: a `<dt>` and its `<dd>`. */
function Fact(handle: Handle<{ children?: RemixNode; label: string }>) {
  return () => (
    <>
      <dt>{handle.props.label}</dt>
      <dd>{handle.props.children}</dd>
    </>
  )
}

/** The two steps in the order the administrator takes them (`20c`; `20m` without an address). */
function Steps(handle: Handle<{ request: VerifiedRequest }>) {
  return () => {
    let { contactEmail, proposedAddress } = handle.props.request
    let numbered = proposedAddress === null ? null : `${proposedAddress.split('@')[0]}2`

    return (
      <section aria-label="Postup" mix={boxStyle}>
        <ol mix={stepsStyle}>
          <li>
            <b>{tied`Založte uživatele v Admin konzoli`}</b>{' '}
            {numbered === null
              ? tied`s adresou podle vzoru jmeno.prijmeni, jméno přepsané latinkou. Přihlašovací údaje nechte Google poslat na ${contactEmail}.`
              : tied`s navrženou adresou. Když je obsazená, přidejte číslo: ${numbered}. Přihlašovací údaje nechte Google poslat na ${contactEmail}.`}
          </li>
          <li>
            <b>{tied`Označte žádost jako založenou.`}</b>{' '}
            {tied`Aplikace odešle žadateli adresu účtu.`}
          </li>
        </ol>
        <div mix={actionsStyle}>
          <a
            class="vdm-btn vdm-btn--outline"
            href={ADMIN_CONSOLE_URL}
            rel="noopener"
            target="_blank"
          >
            Otevřít Admin konzoli
            <NewTabMark />
          </a>
        </div>
      </section>
    )
  }
}

/** `20k`: the name and the surname over the request, each with its own error. */
function NameDialog(handle: Handle<{ form: NameForm; requestId: string }>) {
  return () => {
    let { form, requestId } = handle.props
    let firstError = (['firstName', 'lastName'] as const).find((field) => form.errors[field])

    function field(name: 'firstName' | 'lastName', label: string) {
      let problem = form.errors[name]
      let id = `name-${name}`
      let errorId = `${id}-error`
      return (
        <div class="vdm-field">
          <label class="vdm-field__label" for={id}>
            {label}{' '}
            <span aria-hidden="true" class="vdm-field__required">
              *
            </span>
          </label>
          <input
            aria-describedby={problem === undefined ? undefined : errorId}
            aria-invalid={problem === undefined ? undefined : 'true'}
            autocomplete="off"
            autofocus={(firstError ?? 'firstName') === name ? true : undefined}
            class={
              problem === undefined
                ? 'vdm-field__input'
                : 'vdm-field__input vdm-field__input--error'
            }
            id={id}
            name={name}
            required
            type="text"
            value={form.values[name]}
          />
          {problem === undefined ? null : (
            <span class="vdm-field__error" id={errorId}>
              {tied`${nameProblemText(name, problem)}`}
            </span>
          )}
        </div>
      )
    }

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>Opravit jméno</DialogTitle>
        <form action={routes.admin.correctName.href({ id: requestId })} method="post" noValidate>
          <CsrfField />
          <div class="vdm-dialog__body">
            <p class="vdm-dialog__text">{tied`Oprava jména může změnit i navrženou adresu.`}</p>
            <p class="vdm-form__legend">
              {tied`Pole označená `}
              <span class="vdm-field__required">*</span>
              {tied` jsou povinná.`}
            </p>
            {field('firstName', 'Jméno')}
            {field('lastName', 'Příjmení')}
          </div>
          <div class="vdm-dialog__actions">
            <a
              class="vdm-btn vdm-btn--ghost vdm-btn--sm"
              href={routes.admin.request.href({ id: requestId })}
            >
              Zrušit
            </a>
            <button class="vdm-btn vdm-btn--primary vdm-btn--sm" type="submit">
              Uložit jméno
            </button>
          </div>
        </form>
      </Dialog>
    )
  }
}

/**
 * `20c`: everything the administrator needs to decide on one page: who asks, why, the proposed
 * address to copy and the two steps, with the request's history last. A request that no longer
 * waits shows who decided in place of the steps; _Označit jako založené_ and _Zamítnout_ come
 * with `20d` and `20e`.
 */
export function RequestPage(handle: Handle<RequestPageProps>) {
  return () => {
    let { administrator, history, nameForm, request, toast, waiting } = handle.props
    let id = String(request.id)
    let name = `${request.firstName} ${request.lastName}`
    let isWaiting = request.state === 'waiting'
    let since = request.decision?.at ?? request.verifiedAt
    let origin = entrySourceOrigin(request.source)

    return (
      <Document title={name}>
        <Layout
          active="requests"
          administrator={administrator}
          isInert={nameForm !== undefined}
          title="Žádosti"
          toast={toast}
          waiting={waiting}
        >
          <div mix={columnStyle}>
            <a class="vdm-parentlink" href={routes.admin.index.href()}>
              <span aria-hidden="true">‹</span>
              <span>Žádosti</span>
            </a>
            <div mix={barStyle}>
              <h1 class="vdm-page-title" mix={titleStyle}>
                {name}
              </h1>
              <RequestStatus detail={`od ${calendarDate(since)}`} state={request.state} />
            </div>
            <section aria-label="Údaje žádosti" mix={boxStyle}>
              <dl mix={factsStyle}>
                <Fact label="Kontaktní e-mail">
                  {request.contactEmail} <span mix={metaStyle}>· ověřený kódem</span>
                </Fact>
                <Fact label="Účet chce jako">{REQUEST_KIND_LABELS[request.kind]}</Fact>
                {origin === null ? null : <Fact label="Odkud žádost přišla">{origin}</Fact>}
                {request.message === '' ? null : (
                  <Fact label="Zpráva">
                    <span mix={messageStyle}>{request.message}</span>
                  </Fact>
                )}
                <Fact label="Navržená adresa">
                  {request.proposedAddress === null ? (
                    <span mix={metaStyle}>{keepOneLetterWords(NO_PROPOSED_ADDRESS)}</span>
                  ) : (
                    <CopyButton shown={request.proposedAddress} value={request.proposedAddress} />
                  )}
                </Fact>
              </dl>
              {isWaiting ? (
                <div mix={correctStyle}>
                  <a
                    class="vdm-btn vdm-btn--ghost vdm-btn--sm"
                    href={routes.admin.nameDialog.href({ id })}
                  >
                    Opravit jméno
                  </a>
                </div>
              ) : null}
            </section>
            {request.decision === null ? (
              <Steps request={request} />
            ) : (
              <Callout tone="info">{decidedText(request.decision)}</Callout>
            )}
            <div mix={boxStyle}>
              <div mix={historyBoxStyle}>
                <ol aria-label="Historie žádosti" class="vdm-history">
                  {history.map((event) => (
                    <li class="vdm-history__item" key={event.id}>
                      <span class="vdm-history__time">{historyTime(event.at)}</span>
                      <span class="vdm-history__event">
                        {eventText(event)}
                        {event.kind !== 'mail_failed' && event.administrator !== null ? (
                          <span class="vdm-history__who"> · {event.administrator}</span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                  <li class="vdm-history__item">
                    <span class="vdm-history__time">{historyTime(request.verifiedAt)}</span>
                    <span class="vdm-history__event">Kontaktní e-mail ověřen kódem</span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </Layout>
        {nameForm === undefined ? null : <NameDialog form={nameForm} requestId={id} />}
      </Document>
    )
  }
}
