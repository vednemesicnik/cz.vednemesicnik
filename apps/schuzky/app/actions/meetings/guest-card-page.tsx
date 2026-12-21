import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CardPage } from '@vednemesicnik/ui/public/card-page/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { SoloCard } from '@vednemesicnik/ui/public/solo-card/component.tsx'
import { SoloCardNote } from '@vednemesicnik/ui/public/solo-card-note/component.tsx'
import { SoloCardText } from '@vednemesicnik/ui/public/solo-card-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { PageToasts } from '@vednemesicnik/ui/page-toasts/component.tsx'

import { TALLEST_TOAST } from '../../ui/tallest-toast.ts'
import type { LinkEnding } from '../../domain/guest-link-end.ts'
import { MAX_INVITEES } from '../../domain/public/invitees.ts'
import type { SharedLinkEnd } from '../../domain/shared-link-end.ts'
import { calendarDay } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { OrDivider } from '../../ui/or-divider/component.tsx'
import { Document } from '../document.tsx'

export type GuestChoicePageProps = {
  /** Without the `@`. */
  domain: string
  /** What was typed, kept when the send is refused. */
  email: string
  /** Why the address was refused, under the field. */
  error?: string
  /** The meeting the card stands for. */
  meetingKey: string
  /** The limit's sentence over the field (`10c`). */
  refusal?: string
}

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px', margin: 0 })

/**
 * `10c`, somebody at a meeting's address without a sign-in or a link that holds: the two ways in,
 * Google for an account on the domain and _Poslat odkaz znovu_ for a guest. The card names no
 * meeting, so nothing tells a stranger what is behind the address. The way to Google is a
 * whole-page navigation (`data-rmx-document`), as on the sign-in page. The form loads a whole page
 * too, so that after an error page the browser's step back finds the address typed.
 */
export function GuestChoicePage(handle: Handle<GuestChoicePageProps>) {
  return () => {
    let { domain, email, error, meetingKey, refusal } = handle.props
    let meetingPath = routes.meetings.show.href({ key: meetingKey })
    let start = `${routes.google.start.href()}?${new URLSearchParams({ redirectTo: meetingPath })}`
    return (
      <Document title="Schůzka je jen pro pozvané">
        <CardPage>
          <SoloCard hasWordmark title="Schůzka je jen pro pozvané">
            <ButtonLink data-rmx-document href={start}>
              Přihlásit se přes Google
            </ButtonLink>
            <SoloCardNote isQuiet>{tied`S účtem @${domain}.`}</SoloCardNote>
            <OrDivider />
            <form
              action={routes.meetings.requestLink.href({ key: meetingKey })}
              data-rmx-document
              method="post"
              mix={formStyle}
              noValidate
            >
              <CsrfField />
              {refusal === undefined ? null : <Callout tone="error">{refusal}</Callout>}
              <Field error={error} id="email">
                <FieldLabel>{tied`E-mail, na který přišla pozvánka`}</FieldLabel>
                <FieldInput
                  autocomplete="email"
                  name="email"
                  placeholder="jmeno@external.test"
                  spellcheck="false"
                  type="email"
                  value={email}
                />
              </Field>
              <PendingSubmit
                label="Poslat odkaz znovu"
                pendingLabel={tied`Odesílá se…`}
                size="full-width"
                variant="outline"
              />
            </form>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}

export type LinkSentPageProps = {
  /** The address as it was typed, invited or not: the card says the same for any. */
  email: string
  meetingKey: string
}

/**
 * `10c` after _Poslat odkaz znovu_: the same card for every address, so it tells nobody who is
 * invited. A state, not a way in: no magazine's name.
 */
export function LinkSentPage(handle: Handle<LinkSentPageProps>) {
  return () => {
    let { email, meetingKey } = handle.props
    return (
      <Document title="Podívejte se do e-mailu">
        <CardPage>
          <SoloCard title="Podívejte se do e-mailu">
            <SoloCardText>
              {tied`Pokud vám na adresu ${email} přijde nový osobní odkaz, otevřete ho. Nahradí předchozí.`}
            </SoloCardText>
            <ButtonLink href={routes.meetings.show.href({ key: meetingKey })} variant="ghost">
              Zadat jinou adresu
            </ButtonLink>
          </SoloCard>
          <PageToasts tallest={TALLEST_TOAST} />
        </CardPage>
      </Document>
    )
  }
}

export type ConfirmationSentPageProps = {
  /** The address as it was typed, invited or not: the card says the same for any. */
  email: string
  linkKey: string
  meetingKey: string
  /** The limit's sentence over the card's sentence, after a refused _Poslat znovu_ (`17e`). */
  refusal?: string
  title: string
  toast?: PageToast
}

const cardActionsStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px', margin: 0 })

/**
 * `17e`, after the open link's form: the same card for every address, which says where to look.
 * _Poslat znovu_ sends a new link in place of the last; _Zadat jinou adresu_ goes back to the
 * filled form. Neither button names the vote they act on: the session does.
 */
export function ConfirmationSentPage(handle: Handle<ConfirmationSentPageProps>) {
  return () => {
    let { email, linkKey, meetingKey, refusal, title, toast } = handle.props
    return (
      <Document title="Podívejte se do e-mailu">
        <CardPage>
          <SoloCard title="Podívejte se do e-mailu">
            {refusal === undefined ? null : <Callout tone="error">{refusal}</Callout>}
            <SoloCardText>
              {tied`Na adresu ${email} byl odeslán e-mail s odkazem. Otevřete ho a potvrďte svůj hlas o termínu schůzky „${title}“.`}
            </SoloCardText>
            <form
              action={routes.meetings.sharedSend.href({ key: meetingKey, token: linkKey })}
              method="post"
              mix={cardActionsStyle}
            >
              <CsrfField />
              <Button isFullWidth name="intent" type="submit" value="resend" variant="outline">
                Poslat znovu
              </Button>
              <Button isFullWidth name="intent" type="submit" value="edit" variant="ghost">
                Zadat jinou adresu
              </Button>
            </form>
          </SoloCard>
          {/* The card is drawn once after a send and its address then opens the form, so a resend
              that failed is looked for in the mailbox the card names. */}
          <PageToasts pageHref={null} tallest={TALLEST_TOAST} toast={toast} />
        </CardPage>
      </Document>
    )
  }
}

/** Why the link no longer holds, as the card says it. */
export type EndedLink = LinkEnding | { reason: 'revoked' }

export type LinkEndedPageProps = {
  ended: EndedLink
  /** The meeting's title, so the reader knows which e-mail to throw away. */
  title: string
}

/** The sentence of `Odkaz už neplatí` for each way a link ends (`10c`). */
export function endedSentence(ended: EndedLink, title: string): string {
  switch (ended.reason) {
    case 'revoked':
      return tied`Otevřete novější osobní odkaz z e-mailu k této schůzce. Tento už neplatí.`
    case 'past':
      return tied`Tento osobní odkaz už neplatí. Schůzka ${title} proběhla ${calendarDay(ended.day)}.`
    case 'cancelled':
      return tied`Tento osobní odkaz už neplatí. Schůzka ${title} je zrušená.`
    case 'voting-over':
      /* The copywriter's (thread rkfghral): true until the meeting is cancelled by time. */
      return tied`Tento osobní odkaz už neplatí. Schůzka ${title} nemá potvrzený termín.`
  }
}

/** `10c`, a link that no longer holds: the reason, and nothing more to do here. */
export function LinkEndedPage(handle: Handle<LinkEndedPageProps>) {
  return () => {
    let { ended, title } = handle.props
    return (
      <Document title="Odkaz už neplatí">
        <CardPage>
          <SoloCard title="Odkaz už neplatí">
            <SoloCardText>{endedSentence(ended, title)}</SoloCardText>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}

export type { SharedLinkEnd }

/** The card's title for each way the open link ends (`17g`). */
export function sharedEndTitle(ended: SharedLinkEnd): string {
  switch (ended.reason) {
    case 'voting-over':
      return 'Hlasování skončilo'
    case 'full':
      return 'Schůzka je plná'
    default:
      return 'Odkaz už neplatí'
  }
}

/** What a confirmation link adds to `17g`'s sentence: the vote it carried did not count. */
export const NOT_RECORDED_SENTENCE = tied`Hlas z formuláře se nezaznamenal.`

/** The card's sentence, which names the meeting so the reader knows which message it was. */
function endSentence(ended: SharedLinkEnd, title: string): string {
  switch (ended.reason) {
    case 'off':
      return tied`Otevřený odkaz na schůzku „${title}“ už je vypnutý.`
    case 'replaced':
      return tied`Požádejte organizátora schůzky „${title}“ o nový odkaz. Původní už neplatí.`
    case 'voting-over':
      return tied`Hlasování o schůzce ${title} skončilo ${calendarDay(ended.deadline)}.`
    case 'past':
      return tied`Schůzka „${title}“ proběhla ${calendarDay(ended.day)}.`
    case 'cancelled':
      return tied`Schůzka „${title}“ je zrušená.`
    case 'full':
      return tied`Schůzka „${title}“ už má ${MAX_INVITEES} pozvaných. Pokud se chcete přidat, napište organizátorovi.`
  }
}

/**
 * `17g`'s sentence; from a confirmation e-mail it closes with _Hlas z formuláře se
 * nezaznamenal._, which always stands after the card's sentence (`17g`).
 */
export function sharedEndSentence(
  ended: SharedLinkEnd,
  title: string,
  isFromEmail = false,
): string {
  let sentence = endSentence(ended, title)
  return isFromEmail ? `${sentence} ${NOT_RECORDED_SENTENCE}` : sentence
}

export type SharedLinkEndedPageProps = {
  ended: SharedLinkEnd
  /** Reached from a confirmation e-mail, whose vote did not count (`17g`). */
  isFromEmail?: boolean
  title: string
}

/** `17g`, the open link that takes nobody in: why, and nothing more to do here. */
export function SharedLinkEndedPage(handle: Handle<SharedLinkEndedPageProps>) {
  return () => {
    let { ended, isFromEmail, title } = handle.props
    let cardTitle = sharedEndTitle(ended)
    return (
      <Document title={cardTitle}>
        <CardPage>
          <SoloCard title={cardTitle}>
            <SoloCardText>{sharedEndSentence(ended, title, isFromEmail)}</SoloCardText>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}
