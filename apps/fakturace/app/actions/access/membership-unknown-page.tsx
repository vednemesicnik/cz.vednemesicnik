import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { SharedLook } from '../../ui/shared-look/component.tsx'

export type MembershipUnknownPageProps = {
  editor: LayoutEditor
  orgName: string
  /** Where the person was headed, asked for again by _Zkusit znovu_. */
  retryHref: string
  /** What the address would show: the page of one's own signature, or invoices and customers. */
  subject: 'invoices' | 'signature'
}

const TITLE = {
  invoices: tied`Faktury a odběratele teď nejde ukázat`,
  signature: tied`Podpis teď nejde ukázat`,
}

/**
 * `2b`: the same addresses while nobody knows whether the administrator is in a listed group,
 * because the membership service did not answer. It does not say that they have no access.
 */
export function MembershipUnknownPage(handle: Handle<MembershipUnknownPageProps>) {
  return () => {
    let { editor, orgName, retryHref, subject } = handle.props

    return (
      <Layout editor={editor} orgName={orgName} title={TITLE[subject]}>
        <SharedLook>
          <Callout tone="warning">
            <p style={{ margin: 0 }}>
              {tied`Zkuste to za chvíli znovu. Členství se nepodařilo ověřit.`}
            </p>
            <CalloutActions>
              <ButtonLink href={retryHref} size="sm" variant="outline">
                {tied`Zkusit znovu`}
              </ButtonLink>
            </CalloutActions>
          </Callout>
        </SharedLook>
      </Layout>
    )
  }
}
