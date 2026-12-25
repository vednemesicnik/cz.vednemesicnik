import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { NoAnswerMessage } from '@vednemesicnik/ui/public/no-answer-message/component.tsx'
import {
  PENDING_LOCK_MARK,
  PENDING_SCOPE_MARK,
  PendingSubmit,
  pendingLockStyle,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'

import { CODE_LENGTH } from '../../domain/code.ts'
import { TALLEST_TOAST } from '../../ui/tallest-toast.ts'
import { Document } from '../document.tsx'
import { type FormRefusal, refusalText } from './form-refusal.ts'

export type CodeState =
  | { kind: 'ready' }
  /** A wrong code was entered; `remaining` attempts are left. */
  | { kind: 'wrong'; remaining: number }
  /** Expired, or the fifth wrong code: only a new one helps. */
  | { kind: 'spent' }

/** Where the step's forms and _Opravit údaje_ lead, by the kind's own routes. */
export type CodePaths = { code: string; index: string; resend: string; verify: string }

/** What the button that sends the code says, and while it waits. */
export type CodeSubmitWords = {
  label: string
  /** What the page says when the code was sent and no answer came: the step first. */
  noAnswer: string
  pendingLabel: string
}

export type CodePageProps = {
  email: string
  /** What happened to the last e-mail: a new code went out, or the mail service refused it. */
  notice: 'resent' | 'unsent' | null
  paths: CodePaths
  /** Why _Poslat nový kód_ sent nothing. */
  resendRefusal: FormRefusal | null
  state: CodeState
  submitWords?: CodeSubmitWords
}

const linksStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  justifyContent: 'space-between',
})

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/* The card waits as one (`10g`): its two forms and _Opravit údaje_. The scope draws no box. */
const scopeStyle = css({ display: 'contents' })

const REQUEST_WORDS: CodeSubmitWords = {
  label: 'Odeslat žádost',
  noAnswer: tied`Zkuste žádost odeslat znovu. Pokud už čeká na vyřízení, druhá žádost nevznikne.`,
  pendingLabel: tied`Odesílá se žádost…`,
}

const SENDING_CODE = tied`Odesílá se kód…`

/** A server's message from an earlier attempt, which a send without an answer replaces (`10g`). */
function Earlier(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={replacedByNoAnswerStyle}>{handle.props.children}</div>
}

function attemptsLeft(remaining: number) {
  return remaining === 1
    ? tied`Zkontrolujte kód. Zbývá 1 pokus.`
    : tied`Zkontrolujte kód. Zbývají ${remaining} pokusy.`
}

/**
 * `10b`: the code from the e-mail. It looks the same whether a request from the address is
 * already waiting or not; only the right code tells (`10d`). _Opravit údaje_ goes back to the form
 * filled in; _Poslat nový kód_ sends a new one, and only the newest counts.
 */
export function CodePage(handle: Handle<CodePageProps>) {
  return () => {
    let { email, notice, paths, resendRefusal, state, submitWords = REQUEST_WORDS } = handle.props
    let isSpent = state.kind === 'spent'
    let error = state.kind === 'wrong' ? attemptsLeft(state.remaining) : null

    let resend = (
      <form action={paths.resend} method="post">
        <PendingSubmit
          label="Poslat nový kód"
          pendingLabel={SENDING_CODE}
          size={isSpent ? 'full-width' : 'sm'}
          variant={isSpent ? 'solid' : 'ghost'}
        />
      </form>
    )

    return (
      <Document title="Kód z e-mailu">
        <CardPage>
          <div {...PENDING_SCOPE_MARK} mix={scopeStyle}>
            <SoloCard title="Zadejte kód z e-mailu">
              <NoAnswerMessage
                messages={[
                  { action: paths.verify, text: submitWords.noAnswer },
                  {
                    action: paths.resend,
                    text: tied`Počkejte na e-mail s novým kódem. Dřívější kód už nemusí platit. Pokud e-mail nepřijde, požádejte o další kód.`,
                  },
                ]}
              />
              {isSpent ? (
                <Earlier>
                  <Callout tone="error">{tied`Pošlete si nový kód. Tento už neplatí.`}</Callout>
                </Earlier>
              ) : null}
              {notice === 'resent' ? (
                <Earlier>
                  <Callout tone="info">{tied`Nový kód byl odeslán. Předchozí už neplatí.`}</Callout>
                </Earlier>
              ) : null}
              {notice === 'unsent' ? (
                <Earlier>
                  <Callout tone="error">
                    {tied`Pošlete si nový kód. Kód na ${email} se nepodařilo odeslat.`}
                  </Callout>
                </Earlier>
              ) : null}
              {resendRefusal === null ? null : (
                <Earlier>
                  <Callout tone="error">{refusalText(resendRefusal)}</Callout>
                </Earlier>
              )}
              {/* Unless the mail service refused it, the code went as far as the applicant can tell. */}
              {notice === 'unsent' ? null : (
                <SoloCardText>{tied`Kód byl odeslán na ${email}. Platí 15 minut.`}</SoloCardText>
              )}
              {isSpent ? (
                resend
              ) : (
                <form action={paths.verify} method="post" mix={formStyle}>
                  <Field error={error ?? undefined} isErrorReplacedByNoAnswer>
                    <FieldLabel>Kód</FieldLabel>
                    <FieldInput
                      autocapitalize="characters"
                      autocomplete="one-time-code"
                      autofocus
                      isCode
                      maxLength={CODE_LENGTH + 1}
                      name="code"
                      required
                      spellcheck="false"
                    />
                  </Field>
                  <PendingSubmit
                    label={submitWords.label}
                    pendingLabel={submitWords.pendingLabel}
                    size="full-width"
                  />
                </form>
              )}
              <div mix={linksStyle}>
                <Link {...PENDING_LOCK_MARK} href={paths.index} mix={pendingLockStyle}>
                  Opravit údaje
                </Link>
                {isSpent ? null : resend}
              </div>
            </SoloCard>
          </div>
          {/* _Opravit údaje_ that did not open; the sends are the card's own message. */}
          <PageToasts isSendSaidByPage tallest={TALLEST_TOAST} />
        </CardPage>
      </Document>
    )
  }
}
