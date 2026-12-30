import type { Handle, RemixNode } from 'remix/component'
import { unsafeHTML } from 'remix/component'
import { Document as SharedDocument } from '@vednemesicnik/ui/document/component.tsx'
import { PageChangeWait } from '@vednemesicnik/ui/public/page-change-wait/component.tsx'

import { requestAssets } from '../assets.ts'
import { APP_TOKENS_CSS } from './tokens.ts'

export type DocumentProps = {
  children?: RemixNode
  /** The page's own name; the app's name follows it. */
  title?: string
}

/**
 * The HTML shell of every page of Fakturace (`@vednemesicnik/ui/document/`). The wait of a page
 * change stands first in `body` on every page, so the runtime keeps it from one page to the next.
 */
export function Document(handle: Handle<DocumentProps>) {
  return () => (
    <SharedDocument
      appName="Fakturace"
      assets={requestAssets()}
      head={<style innerHTML={unsafeHTML(APP_TOKENS_CSS)} />}
      title={handle.props.title}
    >
      <PageChangeWait />
      {handle.props.children}
    </SharedDocument>
  )
}
