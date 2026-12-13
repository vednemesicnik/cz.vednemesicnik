import type { Handle } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'

import { ACCOUNT_PROMPT_TEXT } from './account-prompt-text.ts'

export type AccountNudgeProps = {
  /** Where the request for an account is made. */
  askHref: string
  csrfToken: string
  /** Where putting the nudge away is written. */
  dismissHref: string
}

/* What the account is good for, in the paragraph's own line. */
const leadStyle = css({ fontWeight: 'var(--font-weight-semibold)' })

/* Putting it away is the browser's work, so without JavaScript there is nothing to press. */
const dismissStyle = css({ '@media (scripting: none)': { display: 'none' } })

/** The heading of the votes under the nudge, where focus goes when its button disappears. */
const NEXT_HEADING = '[data-overview-section] h2'

/**
 * The nudge to ask for an account in Účty (`13b`). _Teď ne_ takes it off the page at once and
 * writes it in the background: a page drawn anew would lose a vote made and not sent. A write that
 * did not arrive says nothing, and the nudge is there at the next visit.
 */
export const AccountNudge = clientEntry(
  import.meta.url,
  function AccountNudge(handle: Handle<AccountNudgeProps>) {
    let isDismissed = false

    async function dismiss(): Promise<void> {
      let { csrfToken, dismissHref } = handle.props
      isDismissed = true
      /* `keepalive`: the guest may leave the page right after the press. */
      fetch(dismissHref, {
        body: new URLSearchParams({ _csrf: csrfToken }),
        keepalive: true,
        method: 'POST',
      }).catch(() => {})
      await handle.update()
      let heading = document.querySelector<HTMLElement>(NEXT_HEADING)
      if (heading === null) return
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }

    return () =>
      isDismissed ? null : (
        <Callout tone="info">
          <strong mix={leadStyle}>{ACCOUNT_PROMPT_TEXT.nudgeLead}</strong>{' '}
          {ACCOUNT_PROMPT_TEXT.nudge}
          <CalloutActions>
            <ButtonLink
              href={handle.props.askHref}
              rel="noopener"
              size="sm"
              target="_blank"
              variant="outline"
            >
              {ACCOUNT_PROMPT_TEXT.ask}
              <NewTabMark />
            </ButtonLink>
            <Button
              mix={[dismissStyle, on('click', () => void dismiss())]}
              size="sm"
              variant="ghost"
            >
              {ACCOUNT_PROMPT_TEXT.dismiss}
            </Button>
          </CalloutActions>
        </Callout>
      )
  },
)
