import type { Handle } from 'remix/component'

import { ButtonLink } from '../button-link/component.tsx'
import { Callout } from '../callout/component.tsx'
import { CalloutActions } from '../callout-actions/component.tsx'
import { SHOW_JOBS_LABEL } from '../job-labels.ts'

export type JobsBannerProps = {
  /** Where _Úlohy na pozadí_ is; `null` on that page, whose table is right under the banner. */
  href: string | null
  text: string
}

/**
 * The banner over the screens of those who look after the background jobs, once one failed twice
 * in a row or stopped reporting (`14i`): error, one action, no close, as long as the state lasts.
 */
export function JobsBanner(handle: Handle<JobsBannerProps>) {
  return () => {
    let { href, text } = handle.props

    return (
      <Callout tone="error">
        <p style={{ margin: href === null ? 0 : '0 0 8px' }}>{text}</p>
        {href === null ? null : (
          <CalloutActions>
            <ButtonLink href={href} size="sm" variant="outline">
              {SHOW_JOBS_LABEL}
            </ButtonLink>
          </CalloutActions>
        )}
      </Callout>
    )
  }
}
