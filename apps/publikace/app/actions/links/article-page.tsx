import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import {
  ACCOUNT_DISCONNECTED_WARNING,
  ALL_WELCOMES_SENT,
  ANOTHER_ARTICLE_LABEL,
  ARTICLE_PAGE_LEAD,
  ARTICLE_PAGE_TITLE,
  ARTICLES_FOLDER_GONE_WARNING,
  type AuthorInput,
  CREATED_TITLE,
  createdLead,
  type FieldError,
  issueLine,
  OPEN_DOCUMENT_LABEL,
  type SubmitMessage,
  UPLOAD_ARTWORKS_LABEL,
  HAND_OVER_STEP,
} from '../../domain/article.ts'
import { Badge } from '@vednemesicnik/ui/public/badge/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { replacedByNoAnswerStyle } from '@vednemesicnik/ui/public/no-answer-callout/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { LinkPage, type LinkPreview } from '../../ui/link-page/component.tsx'
import { ArticleForm, MESSAGE_ID } from './public/article-form.tsx'
import { DoneHeader } from './done-header.tsx'

/** Why the page cannot create an article right now, said under the lead when it opens (`20a`). */
export type PageWarning = 'disconnected' | 'folder-gone'

export type ArticleFormPageProps = {
  action: string
  authors: readonly AuthorInput[]
  errors: readonly FieldError[]
  formKey: string
  isClosed: boolean
  issueName: string
  /** The answer to a send that did not create the article, above the form (`20c`). */
  message?: SubmitMessage
  /** Set on an answer to a send, so the island focuses what stands above the form. */
  messageKey?: string
  name: string
  preview: LinkPreview
  warning?: PageWarning
}

export type ArticleCreatedPageProps = {
  anotherHref: string
  articleName: string
  artworksUrl: string
  documentUrl: string
  isEveryWelcomeSent: boolean
  issueName: string
  preview: LinkPreview
}

/* The page sets the 8 px between the title and its lead, since neither carries a margin. */
const titleStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const nextStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '15px',
  lineHeight: 1.5,
  margin: 0,
})

const anotherStyle = css({
  alignItems: 'center',
  alignSelf: 'flex-start',
  display: 'inline-flex',
  fontSize: '15px',
  minHeight: '44px',
})

function warningText(warning: PageWarning): string {
  return warning === 'disconnected' ? ACCOUNT_DISCONNECTED_WARNING : ARTICLES_FOLDER_GONE_WARNING
}

/** `20a`–`20c`: the form, with what stands in the way above it. */
export function ArticleFormPage(handle: Handle<ArticleFormPageProps>) {
  return () => {
    let {
      action,
      authors,
      errors,
      formKey,
      isClosed,
      issueName,
      message,
      messageKey,
      name,
      preview,
      warning,
    } = handle.props

    return (
      <LinkPage preview={preview} title={ARTICLE_PAGE_TITLE}>
        <div mix={titleStyle}>
          <span>
            <Badge tone="violet">{issueLine(issueName)}</Badge>
          </span>
          <PageTitle>{ARTICLE_PAGE_TITLE}</PageTitle>
          <PageLead>{ARTICLE_PAGE_LEAD}</PageLead>
        </div>
        {warning === undefined ? null : message === undefined && messageKey !== undefined ? (
          /* A send that met the warning has no other message: the warning is what to focus. */
          <div id={MESSAGE_ID} role="alert" tabIndex={-1}>
            <Callout tone="warning">{warningText(warning)}</Callout>
          </div>
        ) : (
          <Callout tone="warning">{warningText(warning)}</Callout>
        )}
        {message === undefined ? null : (
          <div id={MESSAGE_ID} mix={replacedByNoAnswerStyle} role="alert" tabIndex={-1}>
            <Callout tone="error">
              <CalloutTitle>{message.title}</CalloutTitle>
              <p style={{ margin: 0 }}>{message.text}</p>
            </Callout>
          </div>
        )}
        <ArticleForm
          action={action}
          authors={authors}
          errors={errors}
          formKey={formKey}
          isClosed={isClosed}
          messageKey={messageKey ?? null}
          name={name}
        />
      </LinkPage>
    )
  }
}

/** `20d`: the article exists. The e-mail sentence stands only when it is true for every author. */
export function ArticleCreatedPage(handle: Handle<ArticleCreatedPageProps>) {
  return () => {
    let {
      anotherHref,
      articleName,
      artworksUrl,
      documentUrl,
      isEveryWelcomeSent,
      issueName,
      preview,
    } = handle.props

    return (
      <LinkPage preview={preview} title={CREATED_TITLE}>
        <DoneHeader title={CREATED_TITLE}>
          <PageLead>
            {createdLead(articleName, issueName)}
            {isEveryWelcomeSent ? ` ${ALL_WELCOMES_SENT}` : null}
          </PageLead>
        </DoneHeader>
        <ButtonLink href={documentUrl} isFullWidth size="lg">
          {OPEN_DOCUMENT_LABEL}
        </ButtonLink>
        {artworksUrl === '' ? null : (
          <ButtonLink href={artworksUrl} isFullWidth size="lg" variant="outline">
            {UPLOAD_ARTWORKS_LABEL}
          </ButtonLink>
        )}
        <p mix={nextStyle}>{HAND_OVER_STEP}</p>
        <Link href={anotherHref} mix={anotherStyle}>
          {ANOTHER_ARTICLE_LABEL}
        </Link>
      </LinkPage>
    )
  }
}
