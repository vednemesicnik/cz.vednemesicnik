import type { Handle, RemixNode } from 'remix/component'

import { Document, type DocumentAssets } from '../document/component.tsx'
import { ButtonLink } from '../public/button-link/component.tsx'
import { CardPage } from '../public/card-page/component.tsx'
import { SoloCard } from '../public/solo-card/component.tsx'
import { SoloCardColumn } from '../public/solo-card-column/component.tsx'
import { SoloCardNote } from '../public/solo-card-note/component.tsx'
import { SoloCardText } from '../public/solo-card-text/component.tsx'
import {
  type ErrorWords,
  FORM_REFUSED,
  FORM_UNCERTAIN,
  FORM_UNCERTAIN_RESENDABLE,
  NOT_ALLOWED,
  NOT_FOUND,
  NOT_LOADED,
  RULE_REFUSED,
} from '../public/error-words.ts'

/**
 * 405 is an address only a form is sent to, opened as a page. 422 is a rule of the app that refused
 * a sent form, never the answer to opening an address.
 */
export type ErrorPageStatus = 403 | 404 | 405 | 422 | 500

/** What the page is told of the failure: nothing about the record or the person. */
export type PageFailure = {
  /** Whether a form was sent, not a page opened. */
  isWrite: boolean
  /** The whole sentence of the rule that refused the form, with a 422. */
  refusal?: string
  status: ErrorPageStatus
  url: URL
}

/**
 * Where an app sends the person from a failed address. A reader who may have no account should not
 * get only a link that ends at the sign-in: the link stays in the app's public part, or a sentence
 * says what to do, where the app knows what the reader came for.
 */
export type WayOn = {
  /** Whether the form at the address may be sent again from the page it was sent from (`31e`). */
  isResendable?: boolean
  link?: { href: string; label: string }
  /** Under the card of an address not found, for a reader the link is not for (`31f`). */
  note?: RemixNode
  /** What to do where there is no link: the whole sentence of a refused address (`31f`). */
  step?: string
}

export type ErrorPageProps = {
  appName: string
  assets: DocumentAssets
  failure: PageFailure
  wayOn: WayOn
}

function wordsFor({ isWrite, refusal, status }: PageFailure, isResendable: boolean): ErrorWords {
  if (status === 500) {
    if (!isWrite) return NOT_LOADED
    return isResendable ? FORM_UNCERTAIN_RESENDABLE : FORM_UNCERTAIN
  }
  if (refusal !== undefined) return RULE_REFUSED
  if (isWrite) return FORM_REFUSED
  return status === 403 ? NOT_ALLOWED : NOT_FOUND
}

/**
 * The page an app answers a person with when it has nothing else to show (Portál's `31a`–`31f`): an address
 * or a record not found, a page they may not open, an error of the app's own, a form that
 * ended in any of them, and one that a rule of the app refused. It stands on no session and no database, either of which may be what
 * failed, and holds no island. Each link loads a whole new page (`data-rmx-document`), so nothing
 * of the failed one stays.
 */
export function ErrorPage(handle: Handle<ErrorPageProps>) {
  return () => {
    let { appName, assets, failure, wayOn } = handle.props
    let { isWrite, refusal, status, url } = failure
    let { isResendable = false, link, note, step } = wayOn
    let { text, title } = wordsFor(failure, isResendable)

    let isRetried = status === 500 && !isWrite
    /* The step after a sent form is the browser's Back, and a form safe to send again is lost by
       leaving its page. */
    let isLinked =
      link !== undefined &&
      (isWrite ? !(status === 500 && isResendable) : link.href !== url.pathname)
    let sentence = isWrite || status === 500 ? text : (step ?? text)

    return (
      <Document appName={appName} assets={assets} title={title}>
        <CardPage>
          <SoloCardColumn>
            <SoloCard appName={appName} title={title}>
              {refusal === undefined ? null : <SoloCardText>{refusal}</SoloCardText>}
              {sentence === undefined ? null : <SoloCardText>{sentence}</SoloCardText>}
              {/* An empty address is the one in the address bar, its query included. */}
              {isRetried ? (
                <ButtonLink data-rmx-document href="">
                  Zkusit znovu
                </ButtonLink>
              ) : null}
              {link !== undefined && isLinked ? (
                <ButtonLink
                  data-rmx-document
                  href={link.href}
                  variant={isWrite || isRetried ? 'outline' : 'solid'}
                >
                  {link.label}
                </ButtonLink>
              ) : null}
            </SoloCard>
            {note !== undefined && !isWrite && (status === 404 || status === 405) ? (
              <SoloCardNote>{note}</SoloCardNote>
            ) : null}
          </SoloCardColumn>
        </CardPage>
      </Document>
    )
  }
}
