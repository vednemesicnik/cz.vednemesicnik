import {
  accountCard,
  type AccountView,
} from '@vednemesicnik/server-kit/app-account/account-card.ts'
import { accountDomain } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { AppAccountCard } from '@vednemesicnik/ui/app-account-card/component.tsx'
import { AccountsSection } from '@vednemesicnik/ui/public/accounts-section/component.tsx'
import {
  JobsSummary,
  type JobsSummaryProps,
} from '@vednemesicnik/ui/public/jobs-summary/component.tsx'
import { LinkedSection } from '@vednemesicnik/ui/public/linked-section/component.tsx'
import { MailboxCard } from '@vednemesicnik/ui/public/mailbox-card/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Settings } from '@vednemesicnik/ui/public/settings/component.tsx'
import { SettingsChangesSummary } from '@vednemesicnik/ui/public/settings-changes-summary/component.tsx'
import { UnknownGroupsCheck } from '@vednemesicnik/ui/public/unknown-groups-check/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import type { AccessGroup } from '../../data/access-groups.server.ts'
import { ACCOUNT_WORDS, MAILBOX_CARD_TEXT } from '../../domain/app-account.ts'
import type { Settings as SettingsValues } from '../../domain/invoice.ts'
import { EMAIL_TEXTS } from '../../domain/setting.ts'
import { routes } from '../../routes.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { measuringUnits } from '../../ui/public/plurals.ts'
import { AccessSection, type AddForm } from './access/access-section.tsx'
import { StandingCallout } from './access/standing-callout.tsx'
import { changeTime } from './changes/change-view.tsx'
import { SettingsDialog, type SettingsQuestion } from './settings-dialog.tsx'
import { SignaturesSection, type SignaturesSectionProps } from './signatures/signatures-section.tsx'
import { SheetSection, type SheetSectionProps } from './sheet/sheet-section.tsx'
import { UNITS_TITLE } from './units/units-page.tsx'
import { InvoicingSection } from './invoicing/invoicing-section.tsx'
import { OrganizationSection } from './organization/organization-section.tsx'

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
  /** What _Úlohy na pozadí_ say of the background jobs. */
  jobs: JobsSummaryProps['parts']
  /** `null` before the first one, and the page leaves their section out. */
  latestChange: SettingsChange | null
  question?: SettingsQuestion
  signatures: Omit<SignaturesSectionProps, 'self'>
  settings: SettingsValues
  sheet: SheetSectionProps
}

/** Nastavení (`9a`), in the order every app's Settings have (`packages/ui/docs/components.md`). */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let { groups, groupsCheckLoad, latestChange, question, settings, signatures, ...page } =
      handle.props

    return (
      <Layout
        dialog={
          question === undefined ? undefined : (
            <SettingsDialog
              leavesDrafts={signatures.signer !== null && signatures.issuingPlans > 0}
              question={question}
            />
          )
        }
        editor={page.editor}
        hasOwnHead
        section="settings"
        title="Nastavení"
      >
        <Settings>
          <StandingCallout hasGroup={groups.length > 0} standing={page.editor.standing} />
          <PageTitle>Nastavení</PageTitle>
          <AccessSection
            addForm={page.addForm}
            administrators={page.administrators}
            domain={page.domain}
            groups={groups}
            self={page.editor.email}
          />
          <OrganizationSection settings={settings} />
          <SignaturesSection {...signatures} self={page.editor.email} />
          {groupsCheckLoad === null ? null : (
            <UnknownGroupsCheck
              csrfToken={getCsrfToken(getContext())}
              href={routes.settings.access.checkGroups.href()}
              load={groupsCheckLoad}
            />
          )}
          <InvoicingSection settings={settings} />
          <LinkedSection
            href={routes.settings.email.href()}
            linkLabel="Upravit texty"
            title={EMAIL_TEXTS.title}
          >
            {tied`Výchozí text e‑mailu s fakturou a výchozí text upomínky.`}
          </LinkedSection>
          <LinkedSection
            href={routes.settings.units.href()}
            linkLabel="Upravit jednotky"
            title={UNITS_TITLE}
          >
            {tied`${measuringUnits(settings.units.length)}. Nabízejí se při psaní položek faktury.`}
          </LinkedSection>
          <SheetSection {...page.sheet} />
          <AccountsSection title="Účty Fakturace">
            <AppAccountCard
              {...accountCard(page.account, ACCOUNT_WORDS)}
              connectHref={routes.settings.account.connect.href()}
            />
            <MailboxCard
              email={`fakturace@${accountDomain(page.account.expectedEmail)}`}
              text={MAILBOX_CARD_TEXT}
            />
          </AccountsSection>
          <JobsSummary href={routes.settings.jobs.index.href()} parts={page.jobs} />
          {latestChange === null ? null : (
            <SettingsChangesSummary
              href={routes.settings.changes.href()}
              time={changeTime(latestChange.at)}
              who={latestChange.by}
            />
          )}
        </Settings>
      </Layout>
    )
  }
}
