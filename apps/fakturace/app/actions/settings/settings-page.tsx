import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { DialogReturn } from '@vednemesicnik/ui/public/dialog-return/component.tsx'
import { Settings } from '@vednemesicnik/ui/public/settings/component.tsx'
import { UnknownGroupsCheck } from '@vednemesicnik/ui/public/unknown-groups-check/component.tsx'
import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import type { AccessGroup } from '../../data/access-groups.server.ts'
import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { SharedLook } from '../../ui/shared-look/component.tsx'
import { AccessSection, type AddForm } from './access/access-section.tsx'
import { RemovalDialog, type RemovalQuestion } from './access/removal-dialog.tsx'
import { StandingCallout } from './access/standing-callout.tsx'
import { Signpost, type SignpostProps } from './signpost.tsx'

export type SettingsPageProps = {
  addForm?: AddForm
  administrators: readonly Administrator[]
  /** Without the `@`. */
  domain: string
  editor: LayoutEditor
  groups: readonly AccessGroup[]
  /**
   * New on every load that asks the membership service, once the page stands, about the groups, whose
   * answer shows the notes drawn hidden under them. `null` without a group and under a dialog.
   */
  groupsCheckLoad: string | null
  /** Somebody signs the invoices of the standing orders for the association. */
  hasSigner: boolean
  orgName: string
  question?: RemovalQuestion
  signpost: SignpostProps
}

const signpostRowStyle = css({ marginTop: '28px' })

/** Nastavení (`9a`): _Přístup_, and under it the way to the other sections. */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let { groups, groupsCheckLoad, hasSigner, question, signpost, ...page } = handle.props

    return (
      <Layout
        dialog={
          question === undefined ? undefined : (
            <SharedLook>
              <RemovalDialog hasSigner={hasSigner} question={question} />
            </SharedLook>
          )
        }
        editor={page.editor}
        orgName={page.orgName}
        section="settings"
        title="Nastavení"
      >
        <SharedLook>
          <Settings>
            <StandingCallout hasGroup={groups.length > 0} standing={page.editor.standing} />
            <AccessSection
              addForm={page.addForm}
              administrators={page.administrators}
              domain={page.domain}
              groups={groups}
              self={page.editor.email}
            />
            {/* After a closed question the focus goes back to the _Odebrat_ that opened it. */}
            <DialogReturn />
            {groupsCheckLoad === null ? null : (
              <UnknownGroupsCheck
                csrfToken={getCsrfToken(getContext())}
                href={routes.settings.access.checkGroups.href()}
                load={groupsCheckLoad}
              />
            )}
          </Settings>
        </SharedLook>
        <div mix={signpostRowStyle}>
          <Signpost {...signpost} />
        </div>
      </Layout>
    )
  }
}
