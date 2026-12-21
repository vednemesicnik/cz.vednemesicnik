import type { Handle, RemixNode } from 'remix/component'
import { Document as SharedDocument } from '@vednemesicnik/ui/document/component.tsx'
import { PageChangeWait } from '@vednemesicnik/ui/public/page-change-wait/component.tsx'

import { requestAssets } from '../assets.ts'

export type DocumentProps = {
  children?: RemixNode
  head?: RemixNode
  /** The page's own name; the app's name follows it. */
  title?: string
}

/**
 * The HTML shell of every page of Publikace (`@vednemesicnik/ui/document/`). The wait of a page
 * change (`32a`) stands first in `body` on every page, so the runtime keeps it from one page to
 * the next.
 */
export function Document(handle: Handle<DocumentProps>) {
  return () => {
    let { children, head, title } = handle.props

    return (
      <SharedDocument appName="Publikace" assets={requestAssets()} head={head} title={title}>
        <PageChangeWait />
        {children}
      </SharedDocument>
    )
  }
}
