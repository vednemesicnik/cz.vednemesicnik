import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'

export type SettingsSubpageProps = {
  children?: RemixNode
  editor: LayoutEditor
  /** A page of a table, as wide as its column; without it the page keeps the measure of a form. */
  isWide?: boolean
  title: string
}

const pageStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '20px',
  maxInlineSize: 'var(--editor-main-width)',
  '&[data-wide]': { maxInlineSize: 'none' },
})

/** A page under Settings: the way back to them, its title and what it holds. */
export function SettingsSubpage(handle: Handle<SettingsSubpageProps>) {
  return () => {
    let { children, editor, isWide = false, title } = handle.props
    return (
      <Layout editor={editor} hasOwnHead section="settings" title={title}>
        <div data-wide={isWide ? '' : undefined} mix={pageStyle}>
          <ParentLink href={routes.settings.index.href()}>Nastavení</ParentLink>
          <PageTitle>{title}</PageTitle>
          {children}
        </div>
      </Layout>
    )
  }
}
