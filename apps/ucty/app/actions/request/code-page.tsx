import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { NoAnswerMessage } from '@vednemesicnik/ui/public/no-answer-message/component.tsx'
import {
  PENDING_LOCK_MARK,
  PENDING_SCOPE_MARK,
  PendingSubmit,
  pendingLockStyle,
} from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { SignInCard } from '@vednemesicnik/ui/sign-in-card/component.tsx'

import { CODE_LENGTH } from '../../domain/code.ts'
import { routes } from '../../routes.ts'
import { CardPage } from '../../ui/card-page/component.tsx'
import { Document } from '../document.tsx'
import type { FormRefusal } from './request-page.tsx'

export type CodeState =
  | { kind: 'ready' }
  /** A wrong code was entered; `remaining` attempts are left. */
  | { kind: 'wrong'; remaining: number }
  /** Expired, or the fifth wrong code: only a new one helps. */
  | { kind: 'spent' }

export type CodePageProps = {
  email: string
  /** What happened to the last e-mail: a new code went out, or the mail service refused it. */
  notice: 'resent' | 'unsent' | null
  /** Why _Poslat nový kód_ sent nothing. */
  resendRefusal: FormRefusal | null
  state: CodeState
}

/* `.code` in `navrh.css`: one field for the whole code, a fixed-width face and space between the
   characters, so a code copied by hand has nothing to misread (`10b`, `03a` question 5). Inline,
   because the design system's `vdm-field__input` on the same element would win over a mix. */
const CODE_FIELD_STYLE = {
  fontFamily: 'ui-monospace, monospace',
  fontSize: '22px',
  letterSpacing: '0.2em',
  textAlign: 'center',
  textTransform: 'uppercase',
} as const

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

function resendRefusalText(refusal: FormRefusal) {
  switch (refusal.kind) {
    case 'address':
      return tied`O další kód požádejte nejdřív v ${refusal.at}.`
    case 'daily-cap':
      return tied`O kód zkuste požádat později.`
    case 'network':
      return tied`Zkuste to znovu za hodinu. Z tohoto připojení už přišlo příliš mnoho žádostí.`
  }
}

/**
 * `10b`: the code from the e-mail. It looks the same whether a request from the address is
 * already waiting or not; only the right code tells (`10d`). _Opravit údaje_ goes back to the form
 * filled in; _Poslat nový kód_ sends a new one, and only the newest counts.
 */
export function CodePage(handle: Handle<CodePageProps>) {
  return () => {
    let { email, notice, resendRefusal, state } = handle.props
    let isSpent = state.kind === 'spent'
    let error = state.kind === 'wrong' ? attemptsLeft(state.remaining) : null

    let resend = (
      <form action={routes.request.resend.href()} method="post">
        <PendingSubmit
          emphasis={isSpent ? 'primary' : 'ghost'}
          label="Poslat nový kód"
          pendingLabel={SENDING_CODE}
          size={isSpent ? 'full-width' : 'sm'}
        />
      </form>
    )

    return (
      <Document title="Kód z e-mailu">
        <CardPage>
          <div {...PENDING_SCOPE_MARK} mix={scopeStyle}>
            <SignInCard title="Zadejte kód z e-mailu">
              <NoAnswerMessage
                messages={[
                  {
                    action: routes.request.verify.href(),
                    text: tied`Zkuste žádost odeslat znovu. Pokud už čeká na správce, druhá žádost nevznikne.`,
                  },
                  {
                    action: routes.request.resend.href(),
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
                  <Callout tone="error">{resendRefusalText(resendRefusal)}</Callout>
                </Earlier>
              )}
              {/* Unless the mail service refused it, the code went as far as the applicant can tell. */}
              {notice === 'unsent' ? null : (
                <p class="vdm-signin__text">{tied`Kód byl odeslán na ${email}. Platí 15 minut.`}</p>
              )}
              {isSpent ? (
                resend
              ) : (
                <form action={routes.request.verify.href()} method="post" mix={formStyle}>
                  <div class="vdm-field">
                    <label class="vdm-field__label" for="request-code">
                      Kód
                    </label>
                    <input
                      aria-describedby={error === null ? undefined : 'request-code-error'}
                      aria-invalid={error === null ? undefined : 'true'}
                      autocapitalize="characters"
                      autocomplete="one-time-code"
                      autofocus
                      class={
                        error === null
                          ? 'vdm-field__input'
                          : 'vdm-field__input vdm-field__input--error'
                      }
                      id="request-code"
                      maxLength={CODE_LENGTH + 1}
                      name="code"
                      required
                      spellcheck="false"
                      style={CODE_FIELD_STYLE}
                      type="text"
                    />
                    {error === null ? null : (
                      <span
                        class="vdm-field__hint vdm-field__hint--error"
                        id="request-code-error"
                        mix={replacedByNoAnswerStyle}
                      >
                        {error}
                      </span>
                    )}
                  </div>
                  <PendingSubmit
                    emphasis="primary"
                    label="Odeslat žádost"
                    pendingLabel={tied`Odesílá se žádost…`}
                    size="full-width"
                  />
                </form>
              )}
              <div mix={linksStyle}>
                <a
                  {...PENDING_LOCK_MARK}
                  class="vdm-link"
                  href={routes.home.href()}
                  mix={pendingLockStyle}
                >
                  Opravit údaje
                </a>
                {isSpent ? null : resend}
              </div>
            </SignInCard>
          </div>
        </CardPage>
      </Document>
    )
  }
}
