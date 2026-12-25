import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'
import { BlockFoot } from '../public/block-foot/component.tsx'
import { Button } from '../public/button/component.tsx'
import { ButtonLink } from '../public/button-link/component.tsx'
import { Callout } from '../public/callout/component.tsx'
import { CalloutActions } from '../public/callout-actions/component.tsx'
import { CalloutGroup } from '../public/callout-group/component.tsx'
import { CalloutList } from '../public/callout-list/component.tsx'
import { CalloutTitle } from '../public/callout-title/component.tsx'
import { History } from '../public/history/component.tsx'
import { HistoryItem } from '../public/history-item/component.tsx'
import {
  DETAILS_LABEL,
  HISTORY_FOOT,
  JOBS_TITLE,
  START_LABEL,
  START_ONCE_TEXT,
} from '../public/job-labels.ts'
import { PageTitle } from '../public/page-title/component.tsx'
import { ParentLink } from '../public/parent-link/component.tsx'

/** One run: what came of it, when it started, and who started it. */
export type JobHistoryItem = { event: string; time: string; who: string }

/**
 * While the job is _S chybou_: what holds, and the technical text when the job sent one. While
 * it is _Neběží_: the step as the title, and what the app knows of the job. A warning for what is
 * mended in the app, with the way there (`14e`).
 */
export type JobCallout = {
  action?: { href: string; label: string }
  error: string | null
  /** Whom a failed run was about, a line a recipient over its things (`14e`). */
  groups?: readonly { items: readonly string[]; lead: string }[]
  text: string
  title: string | null
  tone: 'error' | 'warning'
}

export type JobDetailProps = {
  callout: JobCallout | null
  /** The runs, newest first; empty only for a job that never reported. */
  history: readonly JobHistoryItem[]
  /** Where _Úlohy na pozadí_ is, the level up. */
  jobsHref: string
  name: string
  /** Said instead of the history when there is none (`13c`'s sentence). */
  neverText: string
  /**
   * _Spustit teď_ in the head, where it posts; `isOnce` adds the sentence that it runs the job
   * once, for a job that is _Neběží_ (`14e`, `fbxo52ix`). `null` while the job runs.
   */
  start: { action: string; isOnce: boolean } | null
}

/* `14e` draws the job's detail at the design system's text measure (`33b`). */
const pageStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
  maxInlineSize: 'var(--detail-main-width)',
  width: '100%',
})

/* The design system's `.vdm-callout__details`. */
const detailsStyle = css({
  marginTop: '8px',
  '& > summary': { cursor: 'pointer', fontWeight: 500, width: 'fit-content' },
  '& > summary:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  '& > pre': {
    fontSize: '13px',
    margin: '8px 0 0',
    overflowWrap: 'anywhere',
    whiteSpace: 'pre-wrap',
  },
})

const footStyle = css({ marginTop: '14px' })

const neverStyle = css({ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 })

/* The title and _Spustit teď_ on one line, which wraps under the title on a phone (`14e`). */
const headStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  justifyContent: 'space-between',
})

const startStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 12px',
  '& > p': { color: 'var(--text-secondary)', fontSize: '13px', margin: 0 },
  '& > form': { display: 'contents' },
})

/** The `from` of _Spustit teď_ on this page, which the browser comes back to. */
export const START_FROM_JOB = 'job'

/**
 * A job's page (`14e`): what the job reported, one run a line, for the last days the foot names.
 * The technical text is the job's own and waits under a disclosure: the sentence above it is the
 * one that tells the reader where they stand.
 */
export function JobDetail(handle: Handle<JobDetailProps>) {
  return () => {
    let { callout, history, jobsHref, name, neverText, start } = handle.props
    let startOnceId = `start-once-${handle.id}`

    return (
      <div mix={pageStyle}>
        <ParentLink href={jobsHref}>{JOBS_TITLE}</ParentLink>
        <div mix={headStyle}>
          <PageTitle>{name}</PageTitle>
          {start === null ? null : (
            <div mix={startStyle}>
              {start.isOnce ? <p id={startOnceId}>{START_ONCE_TEXT}</p> : null}
              <form action={start.action} method="post">
                <CsrfField />
                <input name="from" type="hidden" value={START_FROM_JOB} />
                <Button
                  aria-describedby={start.isOnce ? startOnceId : undefined}
                  size="sm"
                  type="submit"
                  variant="outline"
                >
                  {START_LABEL}
                </Button>
              </form>
            </div>
          )}
        </div>
        {callout === null ? null : (
          <Callout tone={callout.tone}>
            {callout.title === null ? null : <CalloutTitle>{callout.title}</CalloutTitle>}
            <p style={{ margin: callout.action === undefined ? 0 : '0 0 8px' }}>{callout.text}</p>
            {/* Under the text, which says what the next run does: with twenty addresses it
                would otherwise stand screens away from the title. */}
            {callout.groups?.map((group) => (
              <>
                <CalloutGroup>{group.lead}</CalloutGroup>
                <CalloutList>
                  {group.items.map((item) => (
                    <li>{item}</li>
                  ))}
                </CalloutList>
              </>
            ))}
            {callout.action === undefined ? null : (
              <CalloutActions>
                <ButtonLink href={callout.action.href} size="sm" variant="outline">
                  {callout.action.label}
                </ButtonLink>
              </CalloutActions>
            )}
            {callout.error === null ? null : (
              <details mix={detailsStyle}>
                <summary>{DETAILS_LABEL}</summary>
                <pre>{callout.error}</pre>
              </details>
            )}
          </Callout>
        )}
        {history.length === 0 ? (
          <p mix={neverStyle}>{neverText}</p>
        ) : (
          <History>
            {history.map((item) => (
              <HistoryItem time={item.time} who={item.who}>
                {item.event}
              </HistoryItem>
            ))}
          </History>
        )}
        <BlockFoot mix={footStyle}>{HISTORY_FOOT}</BlockFoot>
      </div>
    )
  }
}
