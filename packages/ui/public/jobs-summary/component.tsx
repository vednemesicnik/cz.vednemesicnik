import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { DetailSection } from '../detail-section/component.tsx'
import { DetailSectionActions } from '../detail-section-actions/component.tsx'
import { DetailSectionHead } from '../detail-section-head/component.tsx'
import { DetailSectionTitle } from '../detail-section-title/component.tsx'
import { JOBS_TITLE, SHOW_JOBS_LABEL } from '../job-labels.ts'
import { Link } from '../link/component.tsx'

export type JobsSummaryProps = {
  /** Where _Úlohy na pozadí_ is. */
  href: string
  /** Lays the section out among the page's others. */
  mix?: Props<'section'>['mix']
  /** The sentence; the names of the jobs stand apart from its text. */
  parts: readonly { isName: boolean; text: string }[]
}

const linkStyle = css({ fontSize: '14px' })

const textStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
})

/** The part _Úlohy na pozadí_ of an app's Settings (`14a`): how the jobs are, in one sentence. */
export function JobsSummary(handle: Handle<JobsSummaryProps>) {
  return () => {
    let { href, mix, parts } = handle.props

    return (
      <DetailSection mix={mix}>
        <DetailSectionHead>
          <DetailSectionTitle>{JOBS_TITLE}</DetailSectionTitle>
          <DetailSectionActions>
            <Link href={href} mix={linkStyle}>
              {SHOW_JOBS_LABEL}
            </Link>
          </DetailSectionActions>
        </DetailSectionHead>
        <p mix={textStyle}>
          {parts.map((part) => (part.isName ? <em>{part.text}</em> : part.text))}
        </p>
      </DetailSection>
    )
  }
}
