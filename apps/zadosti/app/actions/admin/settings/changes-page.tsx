import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { SettingsChangeLine } from '@vednemesicnik/ui/public/settings-change-line/component.tsx'
import { SettingsChanges } from '@vednemesicnik/ui/public/settings-changes/component.tsx'
import { SETTINGS_CHANGES_TITLE } from '@vednemesicnik/ui/public/settings-changes-labels.ts'
import type { Handle } from 'remix/component'

import type { RequestKind } from '../../../domain/request-kinds.ts'
import { settingsField } from '../../../domain/settings-fields.ts'
import { historyTime } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { Document } from '../../document.tsx'
import { KINDS_TITLE } from './settings-words.ts'

export type ChangesPageProps = {
  /** Newest first. */
  changes: readonly SettingsChange[]
  frame: AdminFrame
  kinds: readonly RequestKind[]
}

/** `25a`: who changed what in Settings, and when. Only the kinds' groups change there. */
export function ChangesPage(handle: Handle<ChangesPageProps>) {
  return () => {
    let { changes, frame, kinds } = handle.props

    return (
      <Document title={SETTINGS_CHANGES_TITLE}>
        <Layout active="settings" frame={frame} title="Nastavení">
          <SettingsChanges
            sections={[
              {
                changes: changes.map(({ at, by, field, id, newValue, oldValue }) => ({
                  id,
                  line: (
                    <SettingsChangeLine
                      field={settingsField(kinds, field)}
                      newValue={newValue}
                      oldValue={oldValue}
                    />
                  ),
                  time: historyTime(at),
                  who: by,
                })),
                title: KINDS_TITLE,
              },
            ]}
            settingsHref={routes.admin.settings.index.href()}
          />
        </Layout>
      </Document>
    )
  }
}
