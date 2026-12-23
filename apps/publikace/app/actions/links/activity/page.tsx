import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { newsroomMailbox, personalDataMailbox } from '@vednemesicnik/server-kit/mailboxes.ts'
import { Badge } from '@vednemesicnik/ui/public/badge/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'

import type { AnswerView } from '../../../data/activity-rounds.server.ts'
import type { ActivityAnswer } from '../../../domain/activity-answer.ts'
import {
  AFTER_LEAVING,
  CONFIRM_LABEL,
  CONFIRM_PENDING_LABEL,
  DONE_TITLE,
  doneLead,
  EXPIRED_TITLE,
  expiredText,
  GREETING,
  linkOf,
  OTHER_ANSWER,
  recordKept,
  RETURN_NOT_WANTED,
  UNUSABLE_TEXT,
  UNUSABLE_TITLE,
  WAITING_THANKS,
  WAITING_TITLE,
  waitingLead,
  waitingReason,
  type WithMailbox,
} from '../../../domain/activity-text.ts'
import { PREVIEW_GENERIC_TITLE } from '../../../domain/link.ts'
import { LinkPage } from '../../../ui/link-page/component.tsx'
import { DoneHeader } from '../done-header.tsx'

type SharedProps = {
  /** The association's domain, whose mailboxes the page sends people to. */
  domain: string
  /** Of the preview a messenger or a mail draws, which names nobody. */
  imageUrl: string
}
type AnswerProps = SharedProps & { answer: ActivityAnswer; view: AnswerView }

const badgeAndHeadStyle = css({ display: 'flex', flexDirection: 'column', gap: '10px' })

/* The page sets the 8 px between the title and its lead, since neither carries a margin. */
const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const textStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-md)',
  lineHeight: 'var(--line-height-md)',
  margin: 0,
  textWrap: 'pretty',
})

const otherAnswerStyle = css({ alignItems: 'flex-start', display: 'flex', flexDirection: 'column' })

/* Tall enough for a thumb, on a line of its own. */
const otherLinkStyle = css({ alignItems: 'center', display: 'inline-flex', minHeight: '44px' })

function Sentence(handle: Handle<{ domain: string; text: WithMailbox }>) {
  return () => {
    let { domain, text } = handle.props
    let address =
      text.mailbox === 'newsroom' ? newsroomMailbox(domain) : personalDataMailbox(domain)
    return (
      <>
        {text.before}
        <Link href={`mailto:${address}`}>{address}</Link>.
      </>
    )
  }
}

/** The top of a page that says for whom it stands, with the lead as its children. */
function NamedHead(
  handle: Handle<{
    children?: RemixNode
    name: string
    /** What a greeting opens above the title. */
    opening?: string
    title: string
  }>,
) {
  return () => {
    let { children, name, opening, title } = handle.props
    return (
      <div mix={badgeAndHeadStyle}>
        <span>
          <Badge tone="emerald">{linkOf(name)}</Badge>
        </span>
        {opening === undefined ? null : (
          <p mix={textStyle}>
            {GREETING}
            <br />
            {opening}
          </p>
        )}
        <div mix={headStyle}>
          <PageTitle>{title}</PageTitle>
          <PageLead>{children}</PageLead>
        </div>
      </div>
    )
  }
}

function previewOf(imageUrl: string) {
  return { imageUrl, title: PREVIEW_GENERIC_TITLE }
}

/** `22a`–`22c`: what the button will do, and the button that does it. */
export function AnswerWaitingPage(
  handle: Handle<
    AnswerProps & {
      action: string
      /** Where the other answer to the same question is; `null` where there is none. */
      otherHref: string | null
    }
  >,
) {
  return () => {
    let { action, answer, domain, imageUrl, otherHref, view } = handle.props
    let thanks = WAITING_THANKS[answer]
    let title = WAITING_TITLE[answer]
    return (
      <LinkPage preview={previewOf(imageUrl)} title={title}>
        <NamedHead
          name={view.name}
          opening={waitingReason(answer, view.outsideSince)}
          title={title}
        >
          {waitingLead(answer, view.hasRoles)}
        </NamedHead>
        {answer === 'leave' ? (
          <p mix={textStyle}>
            <Sentence domain={domain} text={recordKept(view.hasRoles)} />
          </p>
        ) : null}
        {thanks === null ? null : <p mix={textStyle}>{thanks}</p>}
        <form action={action} method="post">
          <PendingSubmit
            label={CONFIRM_LABEL[answer]}
            pendingLabel={CONFIRM_PENDING_LABEL}
            size="full-width"
          />
        </form>
        {answer === 'return' ? (
          <p mix={textStyle}>{RETURN_NOT_WANTED}</p>
        ) : otherHref === null ? null : (
          <div mix={otherAnswerStyle}>
            <p mix={textStyle}>{OTHER_ANSWER[answer].text}</p>
            <Link href={otherHref} mix={otherLinkStyle}>
              {OTHER_ANSWER[answer].label}
            </Link>
          </div>
        )}
      </LinkPage>
    )
  }
}

/** `22d`: what the answer asks for holds, whoever brought it about. */
export function AnswerDonePage(handle: Handle<AnswerProps>) {
  return () => {
    let { answer, domain, imageUrl, view } = handle.props
    let title = DONE_TITLE[answer]
    return (
      <LinkPage preview={previewOf(imageUrl)} title={title}>
        <DoneHeader isRedirected title={title}>
          <PageLead>{doneLead(answer, view)}</PageLead>
        </DoneHeader>
        {answer === 'leave' ? (
          <p mix={textStyle}>
            {AFTER_LEAVING.map((text, index) => (
              <>
                {index === 0 ? null : ' '}
                <Sentence domain={domain} text={text} />
              </>
            ))}
          </p>
        ) : null}
      </LinkPage>
    )
  }
}

/** `22e`: the last day the link held, and where to write instead. */
export function AnswerExpiredPage(handle: Handle<AnswerProps>) {
  return () => {
    let { answer, domain, imageUrl, view } = handle.props
    return (
      <LinkPage preview={previewOf(imageUrl)} title={EXPIRED_TITLE}>
        <NamedHead name={view.name} title={EXPIRED_TITLE}>
          <Sentence domain={domain} text={expiredText(answer, view.lastDay)} />
        </NamedHead>
      </LinkPage>
    )
  }
}

/** `22f`: a link that changes nothing, without saying why, nor whose it is. */
export function ActivityLinkUnusablePage(handle: Handle<SharedProps>) {
  return () => {
    let { domain, imageUrl } = handle.props
    return (
      <LinkPage preview={previewOf(imageUrl)} title={UNUSABLE_TITLE}>
        <div mix={headStyle}>
          <PageTitle>{UNUSABLE_TITLE}</PageTitle>
          <PageLead>
            <Sentence domain={domain} text={UNUSABLE_TEXT} />
          </PageLead>
        </div>
      </LinkPage>
    )
  }
}
