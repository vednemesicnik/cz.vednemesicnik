import type { Handle, RemixNode } from 'remix/component'
import { Document as SharedDocument } from '@vednemesicnik/ui/document/component.tsx'
import { PageChangeWait } from '@vednemesicnik/ui/public/page-change-wait/component.tsx'

import { requestAssets } from '../assets.ts'

export type DocumentProps = {
  children?: RemixNode
  /** Search engines leave the page out (`robots`). */
  isUnlisted?: boolean
  /** The page's own name; the app's name follows it. */
  title?: string
}

/**
 * The HTML shell of every page of Žádosti (`@vednemesicnik/ui/document/`). The wait of a page change
 * stands first in `body` on every page, so the runtime keeps it from one page to the next.
 */
export function Document(handle: Handle<DocumentProps>) {
  return () => (
    <SharedDocument
      appName="Žádosti"
      assets={requestAssets()}
      head={handle.props.isUnlisted ? <meta content="noindex" name="robots" /> : undefined}
      title={handle.props.title}
    >
      <PageChangeWait />
      {handle.props.children}
    </SharedDocument>
  )
}
