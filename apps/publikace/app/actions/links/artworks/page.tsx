import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import {
  ANOTHER_BATCH_LABEL,
  type ArtworksMessage,
  CHECK_NAME_LEAD,
  CONSENT_CALLOUT_NOTE,
  CONSENT_CALLOUT_TITLE,
  CONSENT_HOW_TEXT,
  CONSENT_SENT_AFTER_EMAIL,
  CONSENT_SENT_BEFORE_EMAIL,
  type HolderKind,
  type HolderName,
  REFUSED_WRONG_NAME_TEXT,
  refusedOnSent,
  SENT_TITLE,
  sentArtworkLine,
  sentLead,
  WRONG_NAME_TEXT,
} from '../../../domain/artwork.ts'
import { groupNoteLine } from '../../../domain/artwork-group.ts'
import {
  articleBadge,
  groupBadge,
  ARTWORKS_DISCONNECTED_WARNING,
  type ArtworkFieldError,
  ARTWORKS_PAGE_LEAD,
  ARTWORKS_PAGE_TITLE,
} from '../../../domain/public/artwork-form.ts'
import { Badge } from '@vednemesicnik/ui/public/badge/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { LinkPage, type LinkPreview } from '../../../ui/link-page/component.tsx'
import type { PageWarning } from '../article-page.tsx'
import { DoneHeader } from '../done-header.tsx'
import {
  type ArtworkCard,
  ArtworksForm,
  MESSAGE_ID,
  PROVIDER_EMAIL_FIELD,
  PROVIDER_NAME_FIELD,
} from './public/artworks-form.tsx'

/**
 * What the link uploads to, as the page names it: an article, or an artwork group with its note
 * for the designer, empty when it has none (cz.vednemesicnik.publikace#133).
 */
export type PageHolder = { kind: HolderKind; name: string; note: string }

export type ArtworksFormPageProps = {
  action: string
  cards: readonly ArtworkCard[]
  errors: readonly ArtworkFieldError[]
  formKey: string
  holder: PageHolder
  isClosed: boolean
  /** The answer to a send that did not go, above the form (`21d`). */
  message?: ArtworksMessage
  /**
   * New on every answer to a send that met something, so the island focuses what stands above the
   * form even when the same sentence comes twice; `undefined` when the page only opened.
   */
  messageKey?: string
  preview: LinkPreview
  provider: { email: string; name: string }
  uploadAction: string
  warning?: PageWarning
}

export type ArtworksSentPageProps = {
  action: string
  artworks: readonly { author: string | null; name: string; source: string | null }[]
  holder: HolderName
  /** The Mailer refused the request for good: the editors-in-chief take it from here (`21d`). */
  isRefused: boolean
  preview: LinkPreview
  provider: { email: string; name: string }
}

/* The page sets the 8 px between the title and its lead, since neither carries a margin. */
const titleStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const listStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  listStyle: 'none',
  margin: 0,
  padding: 0,
  '& b': { display: 'block', fontSize: '14px', fontWeight: 600, overflowWrap: 'anywhere' },
  '& small': { color: 'var(--text-secondary)', display: 'block', fontSize: '13px' },
})

/* A typed name runs to 200 characters, with or without a space to break at. */
const calloutParagraphStyle = css({
  margin: 0,
  overflowWrap: 'anywhere',
  '& + &': { marginTop: '8px' },
})

const noteStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '14px',
  lineHeight: 1.5,
  margin: 0,
  overflowWrap: 'anywhere',
})

/**
 * The badge names what the link uploads to. A group's note for the designer stands under the
 * title, so that an illustrator knows which texts the artworks go with (`21a`); an article has none.
 */
function Heading(handle: Handle<{ holder: PageHolder }>) {
  return () => {
    let { holder } = handle.props
    return (
      <div mix={titleStyle}>
        <span>
          <Badge tone="emerald">
            {holder.kind === 'group' ? groupBadge(holder.name) : articleBadge(holder.name)}
          </Badge>
        </span>
        <PageTitle>{ARTWORKS_PAGE_TITLE}</PageTitle>
        {holder.kind === 'group' && holder.note !== '' ? (
          <p mix={noteStyle}>{groupNoteLine(holder.note)}</p>
        ) : null}
        <PageLead>{ARTWORKS_PAGE_LEAD}</PageLead>
      </div>
    )
  }
}

/** `21a`, `21b`, `21d`: the form, with what stands in the way above it. */
export function ArtworksFormPage(handle: Handle<ArtworksFormPageProps>) {
  return () => {
    let props = handle.props
    return (
      <LinkPage preview={props.preview} title={ARTWORKS_PAGE_TITLE}>
        <Heading holder={props.holder} />
        {/* A missing folder's warning is the island's, which takes it away once an upload gets
            through; the disconnected account's stays as the server drew it. */}
        {props.warning !== 'disconnected' ? null : props.message === undefined &&
          props.messageKey !== undefined ? (
          /* A send that met the warning has no other message: the warning is what to focus. */
          <div id={MESSAGE_ID} role="alert" tabIndex={-1}>
            <Callout tone="warning">{ARTWORKS_DISCONNECTED_WARNING}</Callout>
          </div>
        ) : (
          <Callout tone="warning">{ARTWORKS_DISCONNECTED_WARNING}</Callout>
        )}
        {props.message === undefined ? null : (
          <div id={MESSAGE_ID} mix={replacedByNoAnswerStyle} role="alert" tabIndex={-1}>
            <Callout tone="error">
              <CalloutTitle>{props.message.title}</CalloutTitle>
              <p style={{ margin: 0 }}>{props.message.text}</p>
            </Callout>
          </div>
        )}
        <ArtworksForm
          action={props.action}
          cards={props.cards}
          errors={props.errors}
          formKey={props.formKey}
          isClosed={props.isClosed || props.warning === 'disconnected'}
          isFolderGone={props.warning === 'folder-gone'}
          messageKey={props.messageKey ?? null}
          provider={props.provider}
          uploadAction={props.uploadAction}
        />
      </LinkPage>
    )
  }
}

/**
 * `21c`: the batch is in. The request's Callout only when the request went; when the Mailer refused
 * it for good, the page says who takes it from here instead (`21d`).
 */
export function ArtworksSentPage(handle: Handle<ArtworksSentPageProps>) {
  return () => {
    let { action, artworks, holder, isRefused, preview, provider } = handle.props
    let refused = refusedOnSent(provider.email)
    return (
      <LinkPage preview={preview} title={SENT_TITLE}>
        <DoneHeader title={SENT_TITLE}>
          <PageLead>{sentLead(artworks.length, holder)}</PageLead>
        </DoneHeader>
        {isRefused ? (
          <Callout tone="warning">
            <CalloutTitle>{refused.title}</CalloutTitle>
            <p mix={calloutParagraphStyle}>{refused.text}</p>
            <p mix={calloutParagraphStyle}>
              {CHECK_NAME_LEAD}
              <strong>{provider.name}</strong>.{REFUSED_WRONG_NAME_TEXT}
            </p>
          </Callout>
        ) : (
          <Callout tone="info">
            <CalloutTitle>{CONSENT_CALLOUT_TITLE}</CalloutTitle>
            <p mix={calloutParagraphStyle}>
              {CONSENT_SENT_BEFORE_EMAIL}
              <strong>
                <EmailAddress email={provider.email} />
              </strong>
              {CONSENT_SENT_AFTER_EMAIL}
              {CHECK_NAME_LEAD}
              <strong>{provider.name}</strong>.
            </p>
            <p mix={calloutParagraphStyle}>{CONSENT_HOW_TEXT}</p>
            <p mix={calloutParagraphStyle}>{WRONG_NAME_TEXT}</p>
            <p mix={calloutParagraphStyle}>{CONSENT_CALLOUT_NOTE}</p>
          </Callout>
        )}
        <ul mix={listStyle}>
          {artworks.map((artwork, index) => (
            <li key={index}>
              <b>{artwork.name}</b>
              <small>{sentArtworkLine(artwork.author, artwork.source)}</small>
            </li>
          ))}
        </ul>
        <form action={action} method="post">
          <input name="intent" type="hidden" value="another" />
          <input name={PROVIDER_NAME_FIELD} type="hidden" value={provider.name} />
          <input name={PROVIDER_EMAIL_FIELD} type="hidden" value={provider.email} />
          <Button isFullWidth size="lg" type="submit" variant="outline">
            {ANOTHER_BATCH_LABEL}
          </Button>
        </form>
      </LinkPage>
    )
  }
}
