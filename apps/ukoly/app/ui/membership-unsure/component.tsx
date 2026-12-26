import type { Handle, RemixNode } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

export type MembershipUnsureProps = {
  /** What cannot be shown: some of the boards on the overview, or the one board a page is about. */
  about: 'board' | 'overview'
  /** What belongs under the sentence, over _Zkusit znovu_. */
  children?: RemixNode
  /** The same page, asked again past the kept answers (`retryHref`). */
  retryHref: string
}

/**
 * The strip of `10c`: the membership service did not answer about a board's group, so the page
 * says so, with _Zkusit znovu_. It never claims that the person is in no group, and on a board's
 * page it does not name the board.
 */
export function MembershipUnsure(handle: Handle<MembershipUnsureProps>) {
  return () => {
    let { about, children, retryHref } = handle.props
    return (
      <Callout tone="warning">
        {about === 'overview' ? (
          <>
            <CalloutTitle>Na přehledu mohou chybět nástěnky</CalloutTitle>
            {tied`Zkuste to za chvíli znovu. Členství se nepodařilo ověřit u všech skupin.`}
          </>
        ) : (
          <>
            <CalloutTitle>Členství teď nelze ověřit</CalloutTitle>
            {tied`Zkuste to za chvíli znovu.`}
          </>
        )}
        {children}
        <CalloutActions>
          <ButtonLink href={retryHref} size="sm" variant="outline">
            Zkusit znovu
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}
