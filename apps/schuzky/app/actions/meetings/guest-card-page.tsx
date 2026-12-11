import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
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

import type { LinkEnding } from '../../domain/guest-link-end.ts'
import { MAX_INVITEES } from '../../domain/public/invitees.ts'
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
 * whole-page navigation (`data-rmx-document`), as on the sign-in page.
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

/** Why the open link takes nobody in (`17g`). */
export type SharedLinkEnd =
  | { reason: 'cancelled' | 'full' | 'off' | 'replaced' }
  /** The meeting took place; `day` is the day it did. */
  | { day: Temporal.PlainDate; reason: 'past' }
  /** Voting ended on `deadline`, and the date is being picked or is confirmed. */
  | { deadline: Temporal.PlainDate; reason: 'voting-over' }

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

/** The card's sentence, which names the meeting so the reader knows which message it was. */
export function sharedEndSentence(ended: SharedLinkEnd, title: string): string {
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

export type SharedLinkEndedPageProps = { ended: SharedLinkEnd; title: string }

/** `17g`, the open link that takes nobody in: why, and nothing more to do here. */
export function SharedLinkEndedPage(handle: Handle<SharedLinkEndedPageProps>) {
  return () => {
    let { ended, title } = handle.props
    let cardTitle = sharedEndTitle(ended)
    return (
      <Document title={cardTitle}>
        <CardPage>
          <SoloCard title={cardTitle}>
            <SoloCardText>{sharedEndSentence(ended, title)}</SoloCardText>
          </SoloCard>
        </CardPage>
      </Document>
    )
  }
}
