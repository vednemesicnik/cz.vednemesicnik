import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { AccessLead } from '../access-lead/component.tsx'
import { DetailSection } from '../detail-section/component.tsx'
import { DetailSectionActions } from '../detail-section-actions/component.tsx'
import { DetailSectionHead } from '../detail-section-head/component.tsx'
import { DetailSectionTitle } from '../detail-section-title/component.tsx'
import { JOBS_TITLE, SHOW_JOBS_LABEL } from '../job-labels.ts'
import { Link } from '../link/component.tsx'

export type JobsSummaryProps = {
  /** Where _Úlohy na pozadí_ is. */
  href: string
  /** The sentence; the names of the jobs stand apart from its text. */
  parts: readonly { isName: boolean; text: string }[]
}

const linkStyle = css({ fontSize: '14px' })

/** The part _Úlohy na pozadí_ of an app's Settings (`14a`): how the jobs are, in one sentence. */
export function JobsSummary(handle: Handle<JobsSummaryProps>) {
  return () => {
    let { href, parts } = handle.props

    return (
      <DetailSection>
        <DetailSectionHead>
          <DetailSectionTitle>{JOBS_TITLE}</DetailSectionTitle>
          <DetailSectionActions>
            <Link href={href} mix={linkStyle}>
              {SHOW_JOBS_LABEL}
            </Link>
          </DetailSectionActions>
        </DetailSectionHead>
        <AccessLead>
          {parts.map((part) => (part.isName ? <em>{part.text}</em> : part.text))}
        </AccessLead>
      </DetailSection>
    )
  }
}
