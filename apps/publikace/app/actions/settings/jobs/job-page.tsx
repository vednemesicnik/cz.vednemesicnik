import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import {
  DETAILS_LABEL,
  HISTORY_FOOT,
  JOBS_TITLE,
  START_LABEL,
  START_ONCE_TEXT,
} from '../../../domain/jobs.ts'
import { routes } from '../../../routes.ts'
import { ParentLink } from '@vednemesicnik/ui/parent-link/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutGroup } from '@vednemesicnik/ui/public/callout-group/component.tsx'
import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Layout } from '../../../ui/layout/component.tsx'
import type { PanelPerson } from '../../../ui/panel/component.tsx'
import type { ToastMessage } from '../../../ui/toast/component.tsx'
import type { DriveStatus } from '../../issues/overview-page.tsx'
import { Document } from '../../document.tsx'

/** One run: what came of it, when it started, and who started it (`historyWho`). */
export type JobHistoryItem = { event: string; time: string; who: string }

/**
 * While the job is _S chybou_: what holds, and the technical text when the job sent one. While
 * it is _Neběží_: the step as the title, and what the app knows of the job. A warning for what is
 * mended in the app, with the way there (`14e`).
 */
export type JobCallout = {
  action?: { href: string; label: string }
  error: string | null
  /** Whom a failed run was about, a line a recipient over its things (`14e`, `ezhxaz35`). */
  groups?: readonly { articles: readonly string[]; lead: string }[]
  text: string
  title: string | null
  tone: 'error' | 'warning'
}

export type JobPageProps = {
  callout: JobCallout | null
  driveAccount: { expectedEmail: string; status: DriveStatus }
  /** The runs, newest first; empty only for a job that never reported. */
  history: readonly JobHistoryItem[]
  name: string
  /** Said instead of the history when there is none (`13c`'s sentence). */
  neverText: string
  person: PanelPerson
  /**
   * _Spustit teď_ in the head, where it posts; `isOnce` adds the sentence that it runs the job
   * once, for a job that is _Neběží_ (`14e`, `fbxo52ix`). `null` while the job runs.
   */
  start: { action: string; isOnce: boolean } | null
  toasts?: readonly ToastMessage[]
}

/* `14e` draws the job's detail at the design system's text measure (`33b`). */
const pageStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
  maxInlineSize: 'var(--detail-main-width)',
  width: '100%',
})

const detailsStyle = css({
  marginTop: '8px',
  '& > summary': { cursor: 'pointer', fontWeight: 500, width: 'fit-content' },
  '& > pre': {
    fontSize: '13px',
    margin: '8px 0 0',
    overflowWrap: 'anywhere',
    whiteSpace: 'pre-wrap',
  },
})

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
 * `/settings/jobs/{job}` (`14e`): what the job reported, one run a line, for the last days the
 * foot names. The technical text is the job's own and waits under a disclosure: the sentence above
 * it is the one that tells the editors where they stand.
 */
export function JobPage(handle: Handle<JobPageProps>) {
  return () => {
    let { callout, driveAccount, history, name, neverText, person, start, toasts } = handle.props
    let startOnceId = `start-once-${handle.id}`

    return (
      <Document title={name}>
        <Layout
          active="settings"
          driveAccount={driveAccount}
          person={person}
          title={name}
          toasts={toasts}
        >
          <div mix={pageStyle}>
            <ParentLink href={routes.settings.jobs.index.href()}>{JOBS_TITLE}</ParentLink>
            <div mix={headStyle}>
              <h1 class="vdm-page-title" style={{ margin: 0 }}>
                {name}
              </h1>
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
                {/* Inline, as the other Callouts write it: `css()` would lose to the design
                    system's own rules for a paragraph in the body. */}
                {callout.title === null ? null : <CalloutTitle>{callout.title}</CalloutTitle>}
                <p style={{ margin: callout.action === undefined ? 0 : '0 0 8px' }}>
                  {callout.text}
                </p>
                {/* Under the text, which says what the next run does: with twenty addresses it
                    would otherwise stand screens away from the title (`ezhxaz35`). */}
                {callout.groups?.map((group) => (
                  <>
                    <CalloutGroup>{group.lead}</CalloutGroup>
                    <CalloutList>
                      {group.articles.map((article) => (
                        <li>{article}</li>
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
              <ol class="vdm-history">
                {history.map((item) => (
                  <li class="vdm-history__item">
                    <span class="vdm-history__time">{item.time}</span>
                    <span class="vdm-history__event">
                      {item.event}
                      <span class="vdm-history__who"> · {item.who}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <div class="vdm-foot">{HISTORY_FOOT}</div>
          </div>
        </Layout>
      </Document>
    )
  }
}
