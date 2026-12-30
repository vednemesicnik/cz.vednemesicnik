import {
  accountCard,
  type AccountView,
} from '@vednemesicnik/server-kit/app-account/account-card.ts'
import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { AppAccountCard } from '@vednemesicnik/ui/app-account-card/component.tsx'
import { AccountsSection } from '@vednemesicnik/ui/public/accounts-section/component.tsx'
import { DialogReturn } from '@vednemesicnik/ui/public/dialog-return/component.tsx'
import { Settings } from '@vednemesicnik/ui/public/settings/component.tsx'
import { SettingsChangesSummary } from '@vednemesicnik/ui/public/settings-changes-summary/component.tsx'
import { UnknownGroupsCheck } from '@vednemesicnik/ui/public/unknown-groups-check/component.tsx'
import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import type { AccessGroup } from '../../data/access-groups.server.ts'
import { ACCOUNT_WORDS } from '../../domain/app-account.ts'
import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { SharedLook } from '../../ui/shared-look/component.tsx'
import { AccessSection, type AddForm } from './access/access-section.tsx'
import { StandingCallout } from './access/standing-callout.tsx'
import { changeTime } from './changes/change-view.tsx'
import { SettingsDialog, type SettingsQuestion } from './settings-dialog.tsx'
import { SignaturesSection, type SignaturesSectionProps } from './signatures/signatures-section.tsx'
import { Signpost, type SignpostProps } from './signpost.tsx'

export type SettingsPageProps = {
  /** The account the accountant's sheet is written as. */
  account: AccountView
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
  /** `null` before the first one, and the page leaves their section out. */
  latestChange: SettingsChange | null
  orgName: string
  question?: SettingsQuestion
  signatures: Omit<SignaturesSectionProps, 'self'>
  signpost: SignpostProps
}

const signpostRowStyle = css({ marginTop: '28px' })

/** Nastavení (`9a`): _Přístup_, _Podpisy_, the way to the other sections, the app's account, and the changes of them all. */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let { groups, groupsCheckLoad, latestChange, question, signatures, signpost, ...page } =
      handle.props

    return (
      <Layout
        dialog={
          question === undefined ? undefined : (
            <SharedLook>
              <SettingsDialog
                leavesDrafts={signatures.signer !== null && signatures.issuingPlans > 0}
                question={question}
              />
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
            <SignaturesSection {...signatures} self={page.editor.email} />
            {/* After a closed question the focus goes back to the button that opened it. */}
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
        <div mix={signpostRowStyle}>
          <SharedLook>
            <Settings>
              <AccountsSection title="Účty Fakturace">
                <AppAccountCard
                  {...accountCard(page.account, ACCOUNT_WORDS)}
                  connectHref={routes.settings.account.connect.href()}
                />
              </AccountsSection>
            </Settings>
          </SharedLook>
        </div>
        {latestChange === null ? null : (
          <div mix={signpostRowStyle}>
            <SharedLook>
              <Settings>
                <SettingsChangesSummary
                  href={routes.settings.changes.href()}
                  time={changeTime(latestChange.at)}
                  who={latestChange.by}
                />
              </Settings>
            </SharedLook>
          </div>
        )}
      </Layout>
    )
  }
}
