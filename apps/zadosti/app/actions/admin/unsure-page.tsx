import type { Handle } from 'remix/component'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'

import type { AdminFrame } from '../../ui/admin-frame.ts'
import { Layout } from '../../ui/layout/component.tsx'
import type { PanelSection } from '../../ui/panel/component.tsx'
import { MembershipUnsure } from '../../ui/membership-unsure/component.tsx'
import { Document } from '../document.tsx'

export type UnsurePageProps = {
  about: 'queues' | 'request'
  active: PanelSection
  frame: AdminFrame
  /** The page's own address, where an action that takes only a form answered with it. */
  pageHref?: string
  title: string
}

/**
 * A page that can show nothing but the strip of `20y`: a queue, or a request, of a kind whose
 * group the membership script did not answer about. Nothing of the kind is on it.
 */
export function UnsurePage(handle: Handle<UnsurePageProps>) {
  return () => {
    let { about, active, frame, pageHref, title } = handle.props
    return (
      <Document title={title}>
        <Layout active={active} frame={frame} pageHref={pageHref} title={title}>
          <PageTitle>{title}</PageTitle>
          <MembershipUnsure about={about} retryHref={frame.retryHref} />
        </Layout>
      </Document>
    )
  }
}
