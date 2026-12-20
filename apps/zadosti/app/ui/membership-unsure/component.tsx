import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

export type MembershipUnsureProps = {
  /**
   * What cannot be shown: some of the queues, under any page's title, or the one request a page
   * is about.
   */
  about: 'queues' | 'request'
  /** The same page, asked again past the kept answers (`retryHref`). */
  retryHref: string
}

/** The same address with `?retry=1`, which asks the membership script again (_Zkusit znovu_). */
export function retryHref(url: URL): string {
  let again = new URL(url)
  again.searchParams.set('retry', '1')
  return `${again.pathname}${again.search}`
}

/**
 * The strip of `20y`: the membership script did not answer about a kind's group, so the page
 * shows nothing of that kind and says so, with _Zkusit znovu_.
 */
export function MembershipUnsure(handle: Handle<MembershipUnsureProps>) {
  return () => {
    let { about, retryHref: href } = handle.props
    return (
      <Callout tone="warning">
        {about === 'queues' ? (
          <>
            <CalloutTitle>V panelu mohou chybět některé druhy žádostí</CalloutTitle>
            {tied`Zkuste to za chvíli znovu. Členství se nepodařilo ověřit u všech skupin.`}
          </>
        ) : (
          <>
            <CalloutTitle>Žádost teď nejde ukázat</CalloutTitle>
            {tied`Zkuste to za chvíli znovu. Členství se nepodařilo ověřit.`}
          </>
        )}
        <CalloutActions>
          <ButtonLink href={href} size="sm" variant="outline">
            Zkusit znovu
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}
