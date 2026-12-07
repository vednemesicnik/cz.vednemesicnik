import type { Handle, RemixNode } from 'remix/component'
import { Document as SharedDocument } from '@vednemesicnik/ui/document/component.tsx'

import { requestAssets } from '../assets.ts'

export type DocumentProps = {
  children?: RemixNode
  /** The page's own name; the app's name follows it. */
  title?: string
}

/** The HTML shell of every page of Schůzky (`@vednemesicnik/ui/document/`). */
export function Document(handle: Handle<DocumentProps>) {
  return () => (
    <SharedDocument appName="Schůzky" assets={requestAssets()} title={handle.props.title}>
      {handle.props.children}
    </SharedDocument>
  )
}
