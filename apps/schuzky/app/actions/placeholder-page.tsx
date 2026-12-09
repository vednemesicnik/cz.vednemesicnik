import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'

import type { SignedInUser } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import type { PageToast } from '../ui/toast.server.ts'
import { Document } from './document.tsx'

export type PlaceholderPageProps = {
  /** A member of an organiser group, who gets the way to _Nová schůzka_. */
  canOrganise: boolean
  toast?: PageToast
  user: SignedInUser
}

/* The title and the button on one line, aligned to the title's top, as a list's header. */
const headStyle = css({
  alignItems: 'start',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  justifyContent: 'space-between',
})

/**
 * What `/` shows a signed-in user until the meetings' overview (`11a`) takes its place: the page
 * shell, its title and, for an organiser, the way to _Nová schůzka_; the release gate holds every
 * path in production.
 */
export function PlaceholderPage(handle: Handle<PlaceholderPageProps>) {
  return () => (
    <Document>
      <Layout active="meetings" title="Schůzky" toast={handle.props.toast} user={handle.props.user}>
        <div mix={headStyle}>
          <PageTitle>Schůzky</PageTitle>
          {handle.props.canOrganise ? (
            <ButtonLink href={routes.meetings.new.href()}>Nová schůzka</ButtonLink>
          ) : null}
        </div>
      </Layout>
    </Document>
  )
}
