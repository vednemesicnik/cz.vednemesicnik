import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { SettingsAccountLine } from '@vednemesicnik/ui/public/settings-account-line/component.tsx'
import { SettingsChangeLine } from '@vednemesicnik/ui/public/settings-change-line/component.tsx'
import { SettingsChanges } from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import { SETTINGS_CHANGES_TITLE } from '@vednemesicnik/ui/public/settings-changes-labels.ts'
import type { Handle } from 'remix/component'

import type { RequestKind } from '../../../domain/request-kinds.ts'
import { ACCOUNT_FIELD, settingsField } from '../../../domain/settings-fields.ts'
import { historyTime } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { Document } from '../../document.tsx'
import { ACCOUNTS_TITLE, KINDS_TITLE } from './settings-words.ts'

export type ChangesPageProps = {
  /** Newest first. */
  changes: readonly SettingsChange[]
  frame: AdminFrame
  kinds: readonly RequestKind[]
}

/** What stands beside the sentence of every change. */
function changeView({ at, by, id }: SettingsChange) {
  return { id, time: historyTime(at), who: by }
}

/** `25a`: who changed what in Settings, and when: the kinds' groups and the app's account. */
export function ChangesPage(handle: Handle<ChangesPageProps>) {
  return () => {
    let { changes, frame, kinds } = handle.props

    return (
      <Document title={SETTINGS_CHANGES_TITLE}>
        <Layout active="settings" frame={frame} title="Nastavení">
          <SettingsChanges
            sections={[
              {
                changes: changes
                  .filter(({ field }) => field !== ACCOUNT_FIELD)
                  .map((change) => ({
                    ...changeView(change),
                    line: (
                      <SettingsChangeLine
                        field={settingsField(kinds, change.field)}
                        newValue={change.newValue}
                        oldValue={change.oldValue}
                      />
                    ),
                  })),
                title: KINDS_TITLE,
              },
              {
                changes: changes
                  .filter(({ field }) => field === ACCOUNT_FIELD)
                  .map((change) => ({
                    ...changeView(change),
                    line: <SettingsAccountLine email={change.newValue ?? ''} />,
                  })),
                title: ACCOUNTS_TITLE,
              },
            ]}
            settingsHref={routes.admin.settings.index.href()}
          />
        </Layout>
      </Document>
    )
  }
}
