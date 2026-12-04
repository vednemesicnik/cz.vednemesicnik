import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/page-column.ts'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { NoAnswerMessage } from '@vednemesicnik/ui/public/no-answer-message/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { EntrySource } from '../../domain/entry-sources.ts'
import {
  type FieldErrors,
  type FieldProblem,
  MESSAGE_MAX_LENGTH,
  NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  type RequestFormValues,
} from '../../domain/request-form.ts'
import { routes } from '../../routes.ts'
import { Document } from '../document.tsx'
import { RequestFrame } from './request-frame.tsx'

/** Why the form came back with nothing sent, above its button (`10a`, `10b`). */
export type FormRefusal =
  | { kind: 'daily-cap' }
  | { kind: 'network' }
  /** Three codes to the address within the hour; the next one can go at `at`. */
  | { at: string; kind: 'address' }

export type RequestPageProps = {
  /** The association's domain, without the `@`. */
  domain: string
  errors: FieldErrors
  /** The form's one-time key: sent again, it leads to the request its first send created (`10g`). */
  formKey: string
  refusal: FormRefusal | null
  source: EntrySource | null
  /** What the form shows filled in: the values sent back, or the unverified request's. */
  values: RequestFormValues | null
}

const KINDS = [
  { label: 'Člen(ka) spolku', value: 'member' },
  { label: 'Šéfredaktor(ka)', value: 'editor_in_chief' },
] as const

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '20px' })

/* Two columns from 768 px, one below it (`10e`); the hint under both belongs to both. */
const namesStyle = css({
  display: 'grid',
  gap: '16px',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  [PHONE]: { gap: '20px', gridTemplateColumns: 'minmax(0, 1fr)' },
})

const namesHintStyle = css({ marginTop: '-12px' })

/* `--vdm-cols` sets the tiles' columns: two side by side, one under the other on a phone. */
const tilesStyle = css({ [PHONE]: { '--vdm-cols': '1' } })

/* `.text` in `navrh.css`. */
const leadStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '15px',
  lineHeight: 1.6,
  margin: 0,
  textWrap: 'pretty',
})

/* `.notice` in `navrh.css`: who sees the data and for how long, above the button. */
const noticeStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.55,
  margin: 0,
  textWrap: 'pretty',
})

function problemText(
  field: 'email' | 'firstName' | 'lastName',
  problem: FieldProblem,
  domain: string,
) {
  switch (field) {
    case 'firstName':
      return tied`Napište jméno.`
    case 'lastName':
      return tied`Napište příjmení.`
    case 'email':
      if (problem === 'association') {
        return tied`Napište kontaktní e-mail mimo doménu @${domain}.`
      }
      return tied`Napište platnou e-mailovou adresu.`
  }
}

function refusalText(refusal: FormRefusal) {
  switch (refusal.kind) {
    case 'network':
      return tied`Zkuste to znovu za hodinu. Z tohoto připojení už přišlo příliš mnoho žádostí.`
    case 'daily-cap':
      return tied`O kód zkuste požádat později.`
    case 'address':
      return tied`O další kód požádejte nejdřív v ${refusal.at}.`
  }
}

/**
 * `10a` and `10e`: the applicant's form. It shows no address, not even as an example: the
 * administrator settles the address, and the applicant learns it from the e-mail that says the
 * account exists. The button says _Pokračovat_, because the request is sent only with the code.
 */
export function RequestPage(handle: Handle<RequestPageProps>) {
  return () => {
    let { domain, errors, formKey, refusal, source, values } = handle.props

    function field(
      name: 'email' | 'firstName' | 'lastName',
      attributes: {
        autocomplete: 'email' | 'family-name' | 'given-name'
        /** A hint under this field alone. */
        hint?: string
        /** A hint this field shares with another, written after both. */
        sharedHintId?: string
        label: string
        maxLength: number
        type: 'email' | 'text'
      },
    ) {
      let problem = errors[name]
      let errorId = `request-${name}-error`
      let hintId = attributes.hint === undefined ? attributes.sharedHintId : `request-${name}-hint`
      let described = [problem === undefined ? undefined : errorId, hintId]
        .filter((id) => id !== undefined)
        .join(' ')
      /* The type is written out in each branch: the input's props are typed by its type. */
      let input = {
        'aria-describedby': described === '' ? undefined : described,
        'aria-invalid': problem === undefined ? undefined : ('true' as const),
        autocomplete: attributes.autocomplete,
        class:
          problem === undefined ? 'vdm-field__input' : 'vdm-field__input vdm-field__input--error',
        defaultValue: values?.[name] ?? '',
        id: `request-${name}`,
        maxLength: attributes.maxLength,
        name,
        required: true,
      }
      return (
        <div class="vdm-field">
          <label class="vdm-field__label" for={`request-${name}`}>
            {attributes.label}{' '}
            <span aria-hidden="true" class="vdm-field__required">
              *
            </span>
          </label>
          {attributes.type === 'email' ? (
            <input {...input} type="email" />
          ) : (
            <input {...input} type="text" />
          )}
          {problem === undefined ? null : (
            <span
              class="vdm-field__hint vdm-field__hint--error"
              id={errorId}
              mix={replacedByNoAnswerStyle}
            >
              {problemText(name, problem, domain)}
            </span>
          )}
          {attributes.hint === undefined ? null : (
            <span class="vdm-field__hint" id={hintId}>
              {attributes.hint}
            </span>
          )}
        </div>
      )
    }

    let kind = values?.kind ?? 'member'

    return (
      <Document title="Žádost o účet">
        <RequestFrame>
          {source === null ? null : (
            <a class="vdm-parentlink" href={source.url}>
              <span aria-hidden="true">‹</span>
              <span>{source.label}</span>
            </a>
          )}
          <h1 class="vdm-page-title">{tied`Účet na doméně spolku`}</h1>
          <p mix={leadStyle}>
            {tied`O účet na doméně @${domain} mohou požádat členové spolku a šéfredaktoři.`}
          </p>
          <form action={routes.request.create.href()} method="post" mix={formStyle} noValidate>
            {source === null ? null : <input name="from" type="hidden" value={source.key} />}
            <input name="formKey" type="hidden" value={formKey} />
            <p class="vdm-form__legend">
              {tied`Pole označená`}{' '}
              <span aria-hidden="true" class="vdm-field__required">
                *
              </span>{' '}
              {tied`jsou povinná.`}
            </p>
            <div mix={namesStyle}>
              {field('firstName', {
                autocomplete: 'given-name',
                label: 'Jméno',
                maxLength: NAME_MAX_LENGTH,
                sharedHintId: 'request-names-hint',
                type: 'text',
              })}
              {field('lastName', {
                autocomplete: 'family-name',
                label: 'Příjmení',
                maxLength: NAME_MAX_LENGTH,
                sharedHintId: 'request-names-hint',
                type: 'text',
              })}
            </div>
            <span class="vdm-field__hint" id="request-names-hint" mix={namesHintStyle}>
              {tied`Napište je tak, jak je chcete mít v adrese účtu.`}
            </span>
            {field('email', {
              autocomplete: 'email',
              hint: tied`Na tuto adresu se odešle kód i zpráva o vyřízení žádosti.`,
              label: 'Kontaktní e-mail',
              maxLength: EMAIL_MAX_LENGTH,
              type: 'email',
            })}
            <fieldset class="vdm-fieldgroup">
              <legend class="vdm-fieldgroup__legend vdm-field__label">
                {tied`Účet chci jako`}{' '}
                <span aria-hidden="true" class="vdm-field__required">
                  *
                </span>
              </legend>
              <div mix={tilesStyle}>
                <div class="vdm-radiogroup vdm-radiogroup--tile">
                  {KINDS.map((option) => (
                    <label class="vdm-radio vdm-radio--tile" key={option.value}>
                      <input
                        checked={option.value === kind}
                        class="vdm-radio__input"
                        name="kind"
                        type="radio"
                        value={option.value}
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
              </div>
            </fieldset>
            <div class="vdm-field">
              <label class="vdm-field__label" for="request-message">
                {tied`Zpráva pro správce`}{' '}
                <span class="vdm-field__optional">{tied`(nepovinné)`}</span>
              </label>
              <textarea
                class="vdm-field__input vdm-field__textarea"
                defaultValue={values?.message ?? ''}
                id="request-message"
                maxLength={MESSAGE_MAX_LENGTH}
                name="message"
                placeholder="Můžete doplnit, od kdy jste ve spolku nebo od kdy vedete redakci."
                rows={3}
              />
            </div>
            <p mix={noticeStyle}>
              {tied`Po potvrzení kontaktního e-mailu žádost uvidí správce. Neověřená žádost se smaže po 24 hodinách, vyřízená 6 měsíců po rozhodnutí.`}
            </p>
            <NoAnswerMessage
              messages={[
                {
                  action: routes.request.create.href(),
                  text: tied`Stiskněte znovu Pokračovat. Stránku neobnovujte. Pokud už kód odešel, dalším stisknutím se nový neodešle.`,
                },
              ]}
            />
            {refusal === null ? null : (
              <div mix={replacedByNoAnswerStyle}>
                <Callout tone="error">{refusalText(refusal)}</Callout>
              </div>
            )}
            <PendingSubmit
              emphasis="primary"
              label="Pokračovat"
              pendingLabel={tied`Odesílá se kód…`}
              size="full-width"
            />
          </form>
        </RequestFrame>
      </Document>
    )
  }
}
