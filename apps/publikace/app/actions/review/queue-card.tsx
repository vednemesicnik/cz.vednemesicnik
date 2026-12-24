import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import { ANSWER_LABEL } from '../../domain/answer.ts'
import { JOBS_TITLE } from '@vednemesicnik/ui/public/job-labels.ts'
import {
  CONSENT_LABEL,
  quotedLabel,
  SHOW_WHOLE_REPLY_LABEL,
  UNDO_LABEL,
} from '../../domain/review.ts'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { ActionMenu, type ActionMenuItem } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import {
  AnswerCompose,
  type AnswerComposeProps,
} from '../../ui/public/answer-compose/component.tsx'
import { StatusTag, type StatusTone } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { QueueItemActions } from '@vednemesicnik/ui/public/queue-item-actions/component.tsx'
import { QueueItemHead } from '@vednemesicnik/ui/public/queue-item-head/component.tsx'
import { QueueItemMore } from '@vednemesicnik/ui/public/queue-item-more/component.tsx'
import { QueueItemOwn } from '@vednemesicnik/ui/public/queue-item-own/component.tsx'
import { QueueItemQuote } from '@vednemesicnik/ui/public/queue-item-quote/component.tsx'
import { QueueItemQuoted } from '@vednemesicnik/ui/public/queue-item-quoted/component.tsx'
import { QueueItemReply } from '@vednemesicnik/ui/public/queue-item-reply/component.tsx'
import { QueueItemSent } from '@vednemesicnik/ui/public/queue-item-sent/component.tsx'
import { QueueItem } from '@vednemesicnik/ui/public/queue-item/component.tsx'
import { QueueCardSubmit } from '../../ui/public/queue-card-submit/component.tsx'
import type { QueueCardQuote } from './quote-view.ts'

/** _Odpovědět_ and the form it opens (`13d`); the token is the page's, added as it is drawn. */
export type QueueCardAnswer = Omit<AnswerComposeProps, 'csrfToken'> & {
  /** `?reply=`, which opens the form on a page without script. `null` hides _Odpovědět_. */
  openHref: string | null
}

/** The answers that went from the app, under the quote (`13e`, `13f`). */
export type QueueCardAnswers = {
  isOpen: boolean
  items: { line: string | null; meta: string; text: string }[]
  title: string
}

/** One card of _Ke kontrole_, as the controller lays it out. */
export type QueueCardView = {
  answer: QueueCardAnswer | null
  answers: QueueCardAnswers | null
  callout: { text: string; title: string | null; tone: 'error' | 'info' } | null
  /** Where _Je to souhlas_ posts, or `null` where the card offers no decision. */
  consentAction: string | null
  /** The reply _Je to souhlas_ confirms, so a newer one that came meanwhile is not. */
  consentReplyId: string | null
  /** The card's anchor, `reply-{id}`: a batch's number, or `clause-{number}` for an article. */
  id: string
  isSettled: boolean
  /** _Úlohy na pozadí_ under an archive that failed (`13c`): the way to the job that retries it. */
  jobsHref: string | null
  /** `Obrazová díla · 2 díla · VDM_2026_5`. */
  kind: string
  menu: { items: ActionMenuItem[]; label: string } | null
  meta: string
  quote: QueueCardQuote | null
  tag: { detail?: string; label: string; tone: StatusTone }
  title: string
  titleHref: string | null
  /** Where _Vrátit_ posts, on the card just decided. */
  undoAction: string | null
}

/** The reply: one text, or the sender's words with each quoted e-mail closed under a line (`13k`). */
function CardQuote(handle: Handle<{ quote: QueueCardQuote }>) {
  return () => {
    let { isClamped, parts } = handle.props.quote
    if (!parts.some((part) => part.kind === 'quoted')) {
      return <QueueItemQuote isClamped={isClamped}>{parts.map(({ text }) => text)}</QueueItemQuote>
    }
    return (
      <QueueItemQuote hasParts>
        {parts.map((part) =>
          part.kind === 'own' ? (
            <QueueItemOwn>{part.text}</QueueItemOwn>
          ) : (
            <QueueItemQuoted summary={quotedLabel(part.lineCount)}>{part.text}</QueueItemQuoted>
          ),
        )}
      </QueueItemQuote>
    )
  }
}

/**
 * The design system's queue item (`13a`, r1oqllvb): what the reply is about, who sent it and
 * when, the reply itself, and what can be done about it. Each action is a form, so it works with
 * no script.
 */
export function QueueCard(handle: Handle<{ card: QueueCardView }>) {
  return () => {
    let { card } = handle.props
    /* The buttons say what they do and the card says which reply: a screen reader hears both. */
    let aboutId = `reply-${card.id}-about`
    let openHref = card.answer?.openHref ?? null
    let hasActions =
      card.consentAction !== null ||
      card.undoAction !== null ||
      card.menu !== null ||
      card.jobsHref !== null ||
      openHref !== null

    return (
      <QueueItem id={`reply-${card.id}`} isSettled={card.isSettled}>
        <QueueItemHead
          aboutId={aboutId}
          kind={card.kind}
          meta={card.meta}
          title={card.title}
          titleHref={card.titleHref ?? undefined}
        >
          <StatusTag detail={card.tag.detail} isOnTint={card.isSettled} tone={card.tag.tone}>
            {card.tag.label}
          </StatusTag>
        </QueueItemHead>
        {card.quote === null ? null : <CardQuote quote={card.quote} />}
        {card.quote?.moreHref ? (
          <QueueItemMore href={card.quote.moreHref}>{SHOW_WHOLE_REPLY_LABEL}</QueueItemMore>
        ) : null}
        {card.answers === null ? null : (
          <QueueItemSent isOpen={card.answers.isOpen} summary={card.answers.title}>
            {card.answers.items.map((item) => (
              <QueueItemReply meta={item.line === null ? item.meta : `${item.meta} · ${item.line}`}>
                {item.text}
              </QueueItemReply>
            ))}
          </QueueItemSent>
        )}
        {card.callout === null ? null : (
          <Callout tone={card.callout.tone}>
            {card.callout.title === null ? null : <CalloutTitle>{card.callout.title}</CalloutTitle>}
            <p style={{ margin: 0 }}>{card.callout.text}</p>
          </Callout>
        )}
        {hasActions ? (
          /* The form stands in for this row while it is open, so the card has one main action
             (`13d`); the island hides and shows it again. `hidden` sits on a wrapper, since
             the row's own `display: flex` would win over the attribute. */
          <div
            hidden={card.answer?.isOpen === true ? true : undefined}
            id={`reply-${card.id}-actions`}
          >
            <QueueItemActions>
              {card.consentAction === null ? null : (
                <form action={card.consentAction} method="post">
                  <CsrfField />
                  <input name="reply" type="hidden" value={card.consentReplyId ?? ''} />
                  <QueueCardSubmit aboutId={aboutId} variant="solid">
                    {CONSENT_LABEL}
                  </QueueCardSubmit>
                </form>
              )}
              {openHref === null ? null : (
                <ButtonLink
                  aria-describedby={aboutId}
                  href={openHref}
                  id={`reply-${card.id}-answer`}
                  size="sm"
                  variant="outline"
                >
                  {ANSWER_LABEL}
                </ButtonLink>
              )}
              {card.undoAction === null ? null : (
                <form action={card.undoAction} method="post">
                  <CsrfField />
                  <QueueCardSubmit aboutId={aboutId} variant="ghost">
                    {UNDO_LABEL}
                  </QueueCardSubmit>
                </form>
              )}
              {card.menu === null ? null : (
                <ActionMenu items={card.menu.items} label={card.menu.label} />
              )}
              {card.jobsHref === null ? null : (
                <ButtonLink href={card.jobsHref} size="sm" variant="outline">
                  {JOBS_TITLE}
                </ButtonLink>
              )}
            </QueueItemActions>
          </div>
        ) : null}
        {card.answer === null ? null : (
          <AnswerCompose {...card.answer} csrfToken={getCsrfToken(getContext())} />
        )}
      </QueueItem>
    )
  }
}
