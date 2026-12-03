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

import type {
  Decision,
  FailedMail,
  RequestEvent,
  VerifiedRequest,
} from '../../../data/requests.server.ts'
import { NO_PROPOSED_ADDRESS } from '../../../domain/address.ts'
import {
  type AddressProblem,
  type DeclineForm,
  type DoneForm,
  type ReasonProblem,
} from '../../../domain/decision-form.ts'
import { entrySourceOrigin } from '../../../domain/entry-sources.ts'
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  type NameForm,
  type NameProblem,
  REQUEST_KIND_LABELS,
} from '../../../domain/request-form.ts'
import { calendarDate, clockTime } from '../../../domain/time.ts'
import type { SignedInAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { DETAIL_COLUMN } from '../../../ui/detail-column.ts'
import { Layout, type PageToast } from '../../../ui/layout/component.tsx'
import { Document } from '../../document.tsx'
import { RequestStatus } from './request-status.tsx'

/** A dialog standing over the page at its own address, with what was typed and what is wrong. */
export type RequestDialog =
  /** _Opravit jméno_ (`20k`). */
  | { form: NameForm; kind: 'name' }
  /** _Označit jako založené_ (`20d`); `domain` is the association's, without the `@`. */
  | { domain: string; form: DoneForm; kind: 'done' }
  /** _Zamítnout žádost_ (`20e`). */
  | { form: DeclineForm; kind: 'decline' }

export type RequestPageProps = {
  administrator: SignedInAdministrator
  dialog?: RequestDialog
  history: readonly RequestEvent[]
  request: VerifiedRequest
  /** The report the previous request left (`20l`, `20n`, `20p`). */
  toast?: PageToast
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

/* _Zamítnout_ stands apart at the row's end (`20c`); on a phone it wraps under the others. */
const declineSlotStyle = css({ marginInlineStart: 'auto' })

/* The reason as the applicant got it, with its line breaks (`20o`). */
const reasonStyle = css({ whiteSpace: 'pre-line' })

const historyBoxStyle = css({ padding: '10px 20px' })

/** `30. 11. 2026, 21:14`, the history's time (`20l`). */
function historyTime(instant: Temporal.Instant): string {
  return `${calendarDate(instant)}, ${clockTime(instant)}`
}

/* The e-mail a `mail_failed` row names: the notice to the administrator, or one to the applicant. */
const MAIL_FAILED: Record<FailedMail, string> = {
  declined: tied`Nepodařilo se odeslat e-mail o zamítnutí žádosti`,
  done: tied`Nepodařilo se odeslat e-mail o založení účtu`,
  notice: tied`Nepodařilo se odeslat upozornění na žádost`,
}

/* The history's row for the decision's e-mail once the mail service took it (`20n`, `20p`). */
const DECISION_MAILED: Record<Decision['kind'], string> = {
  declined: tied`E-mail o zamítnutí žádosti odeslán`,
  done: tied`E-mail o založení účtu odeslán`,
}

/* The title of the callout while the decision's e-mail has not gone (`20p`). */
const DECISION_UNSENT: Record<Decision['kind'], string> = {
  declined: tied`E-mail o zamítnutí žádosti se nepodařilo odeslat`,
  done: tied`E-mail o založení účtu se nepodařilo odeslat`,
}

function eventText(event: RequestEvent): string {
  switch (event.kind) {
    case 'corrected':
      return 'Opraveno jméno'
    case 'done':
      return 'Žádost označena jako založená'
    case 'declined':
      return 'Žádost zamítnuta'
    case 'mail_failed':
      return MAIL_FAILED[event.mail]
  }
}

/** When and by whom the request was decided, the value of _Vyřízeno_ (`20n`, `20o`). */
function decidedText(decision: Decision): string {
  let { at, by } = decision
  return by === null
    ? tied`${calendarDate(at)} v ${clockTime(at)}`
    : tied`${calendarDate(at)} v ${clockTime(at)} · ${by}`
}

function addressProblemText(problem: AddressProblem, domain: string): string {
  switch (problem) {
    case 'missing':
      return tied`Napište adresu založeného účtu.`
    case 'long':
      return tied`Zkontrolujte adresu účtu. Může mít nejvýš ${String(EMAIL_MAX_LENGTH)} znaků.`
    case 'format':
      return tied`Napište platnou adresu, například jmeno.prijmeni@${domain}.`
    case 'domain':
      return tied`Napište adresu na doméně @${domain}.`
  }
}

function reasonProblemText(problem: ReasonProblem): string {
  return problem === 'missing'
    ? tied`Napište důvod pro žadatele.`
    : tied`Zkraťte důvod na nejvýš 1\u00a0000 znaků.`
}

function nameProblemText(field: 'firstName' | 'lastName', problem: NameProblem): string {
  if (problem === 'missing')
    return field === 'firstName' ? tied`Napište jméno.` : tied`Napište příjmení.`
  return field === 'firstName'
    ? tied`Zkraťte jméno na nejvýš ${NAME_MAX_LENGTH} znaků.`
    : tied`Zkraťte příjmení na nejvýš ${NAME_MAX_LENGTH} znaků.`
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
    let id = String(handle.props.request.id)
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
          <a class="vdm-btn vdm-btn--primary" href={routes.admin.doneDialog.href({ id })}>
            {tied`Označit jako založené`}
          </a>
          <span mix={declineSlotStyle}>
            <a class="vdm-btn vdm-btn--ghost" href={routes.admin.declineDialog.href({ id })}>
              Zamítnout
            </a>
          </span>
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
              {nameProblemText(name, problem)}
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

/** What `20d` and `20e` give their one field: label, error, then the hint, which says where the text goes. */
type DecisionFieldProps = {
  error?: string
  hint: string
  label: string
  name: string
  value: string
}

/** The ids and the class the field, its error and its hint share; the id comes from the name. */
function decisionFieldParts({ error, name }: Pick<DecisionFieldProps, 'error' | 'name'>) {
  let id = `decision-${name}`
  let errorId = `${id}-error`
  let hintId = `${id}-hint`
  return {
    describedBy: error === undefined ? hintId : `${errorId} ${hintId}`,
    errorId,
    hintId,
    id,
    inputClass:
      error === undefined ? 'vdm-field__input' : 'vdm-field__input vdm-field__input--error',
  }
}

/** The error under the field, then the hint, which stays under it; their ids come from the name. */
function DecisionFieldNotes(handle: Handle<Pick<DecisionFieldProps, 'error' | 'hint' | 'name'>>) {
  return () => {
    let { error, hint, name } = handle.props
    let { errorId, hintId } = decisionFieldParts({ error, name })

    return (
      <>
        {error === undefined ? null : (
          <span class="vdm-field__error" id={errorId}>
            {error}
          </span>
        )}
        <span class="vdm-field__hint" id={hintId}>
          {hint}
        </span>
      </>
    )
  }
}

/**
 * `20d`'s one field, the created address. Focus starts in it, as in every dialog with a field; no
 * asterisk, as a dialog with one field has none.
 */
function AddressField(handle: Handle<DecisionFieldProps>) {
  return () => {
    let { error, hint, label, name, value } = handle.props
    let { describedBy, id, inputClass } = decisionFieldParts({ error, name })

    return (
      <div class="vdm-field">
        <label class="vdm-field__label" for={id}>
          {label}
        </label>
        <input
          aria-describedby={describedBy}
          aria-invalid={error === undefined ? undefined : 'true'}
          autocomplete="off"
          autofocus
          class={inputClass}
          id={id}
          name={name}
          spellcheck="false"
          type="email"
          value={value}
        />
        <DecisionFieldNotes error={error} hint={hint} name={name} />
      </div>
    )
  }
}

/** `20e`'s one field, the reason, with the same focus and no asterisk. */
function ReasonField(handle: Handle<DecisionFieldProps>) {
  return () => {
    let { error, hint, label, name, value } = handle.props
    let { describedBy, id, inputClass } = decisionFieldParts({ error, name })

    return (
      <div class="vdm-field">
        <label class="vdm-field__label" for={id}>
          {label}
        </label>
        <textarea
          aria-describedby={describedBy}
          aria-invalid={error === undefined ? undefined : 'true'}
          autofocus
          class={`${inputClass} vdm-field__textarea`}
          defaultValue={value}
          id={id}
          name={name}
          rows={5}
        />
        <DecisionFieldNotes error={error} hint={hint} name={name} />
      </div>
    )
  }
}

/** `20d`: the address created in the Admin console, sent to the applicant once it is stored. */
function DoneDialog(
  handle: Handle<{ contactEmail: string; domain: string; form: DoneForm; requestId: string }>,
) {
  return () => {
    let { contactEmail, domain, form, requestId } = handle.props
    let problem = form.errors.createdAddress

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Označit jako založené`}</DialogTitle>
        <form action={routes.admin.markDone.href({ id: requestId })} method="post" noValidate>
          <CsrfField />
          <div class="vdm-dialog__body">
            <p class="vdm-dialog__text">{tied`Rozhodnutí ani adresu nejde později změnit.`}</p>
            <AddressField
              error={problem === undefined ? undefined : addressProblemText(problem, domain)}
              hint={tied`Aplikace ji odešle žadateli na ${contactEmail}.`}
              label={tied`Adresa založeného účtu`}
              name="createdAddress"
              value={form.values.createdAddress}
            />
          </div>
          <div class="vdm-dialog__actions">
            <a
              class="vdm-btn vdm-btn--ghost vdm-btn--sm"
              href={routes.admin.request.href({ id: requestId })}
            >
              Zrušit
            </a>
            <button class="vdm-btn vdm-btn--primary vdm-btn--sm" type="submit">
              {tied`Označit a poslat e-mail`}
            </button>
          </div>
        </form>
      </Dialog>
    )
  }
}

/** `20e`: the reason, sent to the applicant word for word once it is stored. */
function DeclineDialog(
  handle: Handle<{ contactEmail: string; form: DeclineForm; requestId: string }>,
) {
  return () => {
    let { contactEmail, form, requestId } = handle.props
    let problem = form.errors.reason

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Zamítnout žádost`}</DialogTitle>
        <form action={routes.admin.decline.href({ id: requestId })} method="post" noValidate>
          <CsrfField />
          <div class="vdm-dialog__body">
            <p class="vdm-dialog__text">{tied`Rozhodnutí ani důvod nejde později změnit.`}</p>
            <ReasonField
              error={problem === undefined ? undefined : reasonProblemText(problem)}
              hint={tied`Aplikace odešle důvod beze změn na ${contactEmail}.`}
              label={tied`Důvod pro žadatele`}
              name="reason"
              value={form.values.reason}
            />
          </div>
          <div class="vdm-dialog__actions">
            <a
              class="vdm-btn vdm-btn--ghost vdm-btn--sm"
              href={routes.admin.request.href({ id: requestId })}
            >
              Zrušit
            </a>
            <button class="vdm-btn vdm-btn--danger vdm-btn--sm" type="submit">
              {tied`Zamítnout a poslat e-mail`}
            </button>
          </div>
        </form>
      </Dialog>
    )
  }
}

/**
 * `20n`, `20o`: how the request ended, in place of the steps. The address the applicant got with
 * _Kopírovat_, or the reason in full, and who decided when.
 */
function DecisionFacts(handle: Handle<{ decision: Decision }>) {
  return () => {
    let { decision } = handle.props
    return (
      <div mix={boxStyle}>
        <dl mix={factsStyle}>
          {decision.kind === 'done' ? (
            <Fact label={tied`Adresa založeného účtu`}>
              <CopyButton shown={decision.createdAddress} value={decision.createdAddress} />
            </Fact>
          ) : (
            <Fact label={tied`Důvod zamítnutí`}>
              <span mix={reasonStyle}>{decision.reason}</span>
            </Fact>
          )}
          <Fact label="Vyřízeno">{decidedText(decision)}</Fact>
        </dl>
      </div>
    )
  }
}

/**
 * `20p`: the decision stands, its e-mail has not gone. It stays on every visit until the mail
 * service takes it; _Poslat znovu_ sends the same e-mail with the same key.
 */
function UnsentCallout(handle: Handle<{ kind: Decision['kind']; requestId: string }>) {
  return () => {
    let { kind, requestId } = handle.props
    return (
      <Callout tone="error">
        <strong class="vdm-callout__title">{DECISION_UNSENT[kind]}</strong>
        <span>{tied`Rozhodnutí platí.`}</span>
        <form
          action={routes.admin.resendMail.href({ id: requestId })}
          class="vdm-callout__actions"
          method="post"
        >
          <CsrfField />
          <button class="vdm-btn vdm-btn--outline vdm-btn--sm" type="submit">
            Poslat znovu
          </button>
        </form>
      </Callout>
    )
  }
}

/**
 * `20c`: everything the administrator needs to decide on one page: who asks, why, the proposed
 * address to copy and the two steps, with the request's history last. A decided request shows
 * how it ended in place of the steps (`20n`, `20o`), and the callout of `20p` while its e-mail
 * has not gone.
 */
export function RequestPage(handle: Handle<RequestPageProps>) {
  return () => {
    let { administrator, dialog, history, request, toast, waiting } = handle.props
    let { decision } = request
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
          isInert={dialog !== undefined}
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
            {decision !== null && decision.mailedAt === null ? (
              <UnsentCallout kind={decision.kind} requestId={id} />
            ) : null}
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
                {decision === null ? (
                  <Fact label="Navržená adresa">
                    {request.proposedAddress === null ? (
                      <span mix={metaStyle}>{keepOneLetterWords(NO_PROPOSED_ADDRESS)}</span>
                    ) : (
                      <CopyButton shown={request.proposedAddress} value={request.proposedAddress} />
                    )}
                  </Fact>
                ) : null}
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
            {decision === null ? (
              <Steps request={request} />
            ) : (
              <DecisionFacts decision={decision} />
            )}
            <div mix={boxStyle}>
              <div mix={historyBoxStyle}>
                <ol aria-label="Historie žádosti" class="vdm-history">
                  {decision?.mailedAt == null ? null : (
                    <li class="vdm-history__item">
                      <span class="vdm-history__time">{historyTime(decision.mailedAt)}</span>
                      <span class="vdm-history__event">{DECISION_MAILED[decision.kind]}</span>
                    </li>
                  )}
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
        {dialog?.kind === 'name' ? <NameDialog form={dialog.form} requestId={id} /> : null}
        {dialog?.kind === 'done' ? (
          <DoneDialog
            contactEmail={request.contactEmail}
            domain={dialog.domain}
            form={dialog.form}
            requestId={id}
          />
        ) : null}
        {dialog?.kind === 'decline' ? (
          <DeclineDialog contactEmail={request.contactEmail} form={dialog.form} requestId={id} />
        ) : null}
      </Document>
    )
  }
}
