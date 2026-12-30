import type { Handle } from 'remix/component'

import { JOBS_TITLE, SHOW_JOBS_LABEL } from '../job-labels.ts'
import { LinkedSection } from '../linked-section/component.tsx'

export type JobsSummaryProps = {
  /** Where _Úlohy na pozadí_ is. */
  href: string
  /** The sentence; the names of the jobs stand apart from its text. */
  parts: readonly { isName: boolean; text: string }[]
}

/** The part _Úlohy na pozadí_ of an app's Settings (`14a`): how the jobs are, in one sentence. */
export function JobsSummary(handle: Handle<JobsSummaryProps>) {
  return () => {
    let { href, parts } = handle.props

    return (
      <LinkedSection href={href} linkLabel={SHOW_JOBS_LABEL} title={JOBS_TITLE}>
        {parts.map((part) => (part.isName ? <em>{part.text}</em> : part.text))}
      </LinkedSection>
    )
  }
}
