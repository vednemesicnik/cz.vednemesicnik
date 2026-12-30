import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import { UNIT_FIELD, type UnitErrors } from '../../../domain/units-form.ts'
import { routes } from '../../../routes.ts'
import type { LayoutEditor } from '../../../ui/layout-editor.ts'
import { settingsFormStyle } from '../settings-form-style.ts'
import { SettingsSubpage } from '../settings-subpage.tsx'
import { UnitRows } from './public/unit-rows.tsx'

export const UNITS_TITLE = tied`Měrné jednotky`

export type UnitsPageProps = {
  editor: LayoutEditor
  errors: UnitErrors
  /** The units as they are stored, or as a refused form sent them. */
  rows: readonly string[]
}

/** _Měrné jednotky_ (`9k`): what the items of an invoice may be counted in. */
export function UnitsPage(handle: Handle<UnitsPageProps>) {
  return () => {
    let { editor, errors, rows } = handle.props
    return (
      <SettingsSubpage editor={editor} title={UNITS_TITLE}>
        <AccessLead>
          {tied`Tyto jednotky se nabízejí ve sloupci MJ při psaní položek faktury.`}
        </AccessLead>
        <form
          action={routes.settings.saveUnits.href()}
          data-rmx-reset-scroll="false"
          method="post"
          mix={settingsFormStyle}
          noValidate
        >
          <CsrfField />
          <UnitRows errors={errors} name={UNIT_FIELD} rows={[...rows]} />
          <PendingSubmit label="Uložit" pendingLabel="Ukládá se…" size="md" />
        </form>
      </SettingsSubpage>
    )
  }
}
