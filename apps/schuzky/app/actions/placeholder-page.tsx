import type { Handle } from 'remix/component'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'

import type { SignedInUser } from '../middleware/auth.server.ts'
import { Layout } from '../ui/layout/component.tsx'
import type { PageToast } from '../ui/toast.server.ts'
import { Document } from './document.tsx'

export type PlaceholderPageProps = {
  toast?: PageToast
  user: SignedInUser
}

/**
 * What `/` shows a signed-in user until the meetings' overview (`11a`) takes its place: the page
 * shell and its title, nothing else, since the release gate holds every path in production.
 */
export function PlaceholderPage(handle: Handle<PlaceholderPageProps>) {
  return () => (
    <Document>
      <Layout active="meetings" title="Schůzky" toast={handle.props.toast} user={handle.props.user}>
        <PageTitle>Schůzky</PageTitle>
      </Layout>
    </Document>
  )
}
