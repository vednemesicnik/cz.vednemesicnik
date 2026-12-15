import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { Document, type DocumentAssets } from '../document/component.tsx'
import { PageTitle } from '../public/page-title/component.tsx'
import { PAGE_COLUMN } from '../public/page-column.ts'
import { RollingNumberDemo } from './public/rolling-number-demo.tsx'

const mainStyle = css(PAGE_COLUMN)

/** The page of the one component being tried out. */
export function PrototypePage(handle: Handle<{ assets: DocumentAssets }>) {
  return () => (
    <Document appName="Prototyp" assets={handle.props.assets} title="RollingNumber">
      <main mix={mainStyle}>
        <PageTitle>RollingNumber</PageTitle>
        <RollingNumberDemo />
      </main>
    </Document>
  )
}
