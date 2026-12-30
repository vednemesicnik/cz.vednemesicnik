import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { EMAIL_TEXTS, type SettingFields } from '../../../domain/setting.ts'
import { routes } from '../../../routes.ts'
import type { LayoutEditor } from '../../../ui/layout-editor.ts'
import { settingsFormStyle } from '../settings-form-style.ts'
import { SettingsSubpage } from '../settings-subpage.tsx'
import { SettingField } from '../values/setting-field.tsx'

/** _E‑maily_ (`9j`): the texts an invoice and a reminder go out with by default. */
export function EmailPage(handle: Handle<{ editor: LayoutEditor; values: SettingFields }>) {
  return () => {
    let { editor, values } = handle.props
    return (
      <SettingsSubpage editor={editor} title={EMAIL_TEXTS.title}>
        <AccessLead>
          {tied`Před odesláním můžete výchozí text e‑mailu s fakturou i text upomínky upravit.`}
        </AccessLead>
        <form
          action={routes.settings.saveEmail.href()}
          data-rmx-reset-scroll="false"
          method="post"
          mix={settingsFormStyle}
        >
          <CsrfField />
          {EMAIL_TEXTS.fields.map((field) => (
            <SettingField
              error={undefined}
              field={field}
              hasFocus={false}
              value={values[field.name] ?? ''}
            />
          ))}
          <PendingSubmit label="Uložit" pendingLabel="Ukládá se…" size="md" />
        </form>
      </SettingsSubpage>
    )
  }
}
