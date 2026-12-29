import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { SharedLook } from '../../ui/shared-look/component.tsx'

export type MembersOnlyPageProps = { editor: LayoutEditor; orgName: string }

/**
 * `2b`: an address of the invoices, the customers or the signature, opened by an administrator who
 * is in none of the listed groups. It is refused in place, with the panel and a way on, since they
 * are inside and may yet be added to a group. It never says whether the record exists.
 */
export function MembersOnlyPage(handle: Handle<MembersOnlyPageProps>) {
  return () => (
    <Layout
      editor={handle.props.editor}
      orgName={handle.props.orgName}
      title={tied`Sem mají přístup jen členové vybraných skupin`}
    >
      <SharedLook>
        <EmptyState>
          <EmptyStateText>
            {tied`Které to jsou, uvidíte v Nastavení. O přidání do skupiny požádejte správce domény.`}
          </EmptyStateText>
          <ButtonLink href={routes.settings.index.href()} size="sm">
            {tied`Přejít do Nastavení`}
          </ButtonLink>
        </EmptyState>
      </SharedLook>
    </Layout>
  )
}
