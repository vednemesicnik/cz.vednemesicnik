import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { FieldGroupLegend } from '@vednemesicnik/ui/public/field-group-legend/component.tsx'
import { FieldGroup } from '@vednemesicnik/ui/public/field-group/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { NoAnswerMessage } from '@vednemesicnik/ui/public/no-answer-message/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RadioTileGroup } from '@vednemesicnik/ui/public/radio-tile-group/component.tsx'
import { RadioTile } from '@vednemesicnik/ui/public/radio-tile/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { SharedHint } from '@vednemesicnik/ui/public/shared-hint/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { EntrySource } from '../../domain/entry-sources.ts'
import {
  type FieldErrors,
  type FieldProblem,
  MESSAGE_MAX_LENGTH,
  NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  HONEYPOT_FIELD,
  type RequestFormValues,
  STAMP_FIELD,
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
  /** The instant the form was drawn, signed: the honeypot's time (`form-stamp.server.ts`). */
  drawnAt: string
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

/* `--vdm-cols` sets the tiles' columns: two side by side, one under the other on a phone. */
const tilesStyle = css({ [PHONE]: { '--vdm-cols': '1' } })

/* The page sets the 8 px between the title and its lead, since neither carries a margin. */
const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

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
    let { domain, drawnAt, errors, formKey, refusal, source, values } = handle.props
    /* `10h`: the form comes back with focus on the first field in error, in the page's order. */
    let firstInError = (['firstName', 'lastName', 'email'] as const).find(
      (name) => errors[name] !== undefined,
    )

    function field(
      name: 'email' | 'firstName' | 'lastName',
      attributes: {
        autocomplete: 'email' | 'family-name' | 'given-name'
        /** A hint under this field alone. */
        hint?: string
        label: string
        maxLength: number
        type: 'email' | 'text'
      },
    ) {
      let problem = errors[name]
      return (
        <Field
          error={problem === undefined ? undefined : problemText(name, problem, domain)}
          hint={attributes.hint}
          isErrorReplacedByNoAnswer
          isRequired
        >
          <FieldLabel>{attributes.label}</FieldLabel>
          <FieldInput
            autocomplete={attributes.autocomplete}
            autofocus={name === firstInError ? true : undefined}
            defaultValue={values?.[name] ?? ''}
            maxLength={attributes.maxLength}
            name={name}
            type={attributes.type}
          />
        </Field>
      )
    }

    let kind = values?.kind ?? 'member'

    return (
      <Document title="Žádost o účet">
        <RequestFrame>
          {source === null ? null : <ParentLink href={source.url}>{source.label}</ParentLink>}
          <div mix={headStyle}>
            <PageTitle>{tied`Účet na doméně spolku`}</PageTitle>
            <PageLead>
              {tied`O účet na doméně @${domain} mohou požádat členové spolku a šéfredaktoři.`}
            </PageLead>
          </div>
          <form action={routes.request.create.href()} method="post" mix={formStyle} noValidate>
            {source === null ? null : <input name="from" type="hidden" value={source.key} />}
            <input name="formKey" type="hidden" value={formKey} />
            <input name={STAMP_FIELD} type="hidden" value={drawnAt} />
            {/* The honeypot's field. `hidden` keeps it out of the layout, the accessibility tree,
                the tab order and autofill, so no person fills it; a bot that fills every field
                fills it too. */}
            <div hidden>
              <label>
                Fax
                <input autocomplete="off" name={HONEYPOT_FIELD} tabIndex={-1} type="text" />
              </label>
            </div>
            <RequiredLegend />
            <SharedHint hint={tied`Napište je tak, jak je chcete mít v adrese účtu.`}>
              <div mix={namesStyle}>
                {field('firstName', {
                  autocomplete: 'given-name',
                  label: 'Jméno',
                  maxLength: NAME_MAX_LENGTH,
                  type: 'text',
                })}
                {field('lastName', {
                  autocomplete: 'family-name',
                  label: 'Příjmení',
                  maxLength: NAME_MAX_LENGTH,
                  type: 'text',
                })}
              </div>
            </SharedHint>
            {field('email', {
              autocomplete: 'email',
              hint: tied`Na tuto adresu se odešle kód i zpráva o vyřízení žádosti.`,
              label: 'Kontaktní e-mail',
              maxLength: EMAIL_MAX_LENGTH,
              type: 'email',
            })}
            <FieldGroup isRequired>
              <FieldGroupLegend>{tied`Účet chci jako`}</FieldGroupLegend>
              <RadioTileGroup mix={tilesStyle}>
                {KINDS.map((option) => (
                  <RadioTile
                    checked={option.value === kind}
                    key={option.value}
                    name="kind"
                    value={option.value}
                  >
                    {option.label}
                  </RadioTile>
                ))}
              </RadioTileGroup>
            </FieldGroup>
            <Field isOptional>
              <FieldLabel>{tied`Zpráva pro správce`}</FieldLabel>
              <FieldTextarea
                defaultValue={values?.message ?? ''}
                maxLength={MESSAGE_MAX_LENGTH}
                name="message"
                placeholder="Můžete doplnit, od kdy jste ve spolku nebo od kdy vedete redakci."
                rows={3}
              />
            </Field>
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
