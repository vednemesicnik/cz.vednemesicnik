import { createAction } from 'remix/router'

import { checkUnitRows, readUnitRows } from '../../../domain/units-form.ts'
import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { saveSettings } from '../save-settings.ts'
import { UnitsPage } from './units-page.tsx'

/** The page of the units. */
export const showUnits = createAction(routes.settings.units, {
  middleware: [requireAdministrator()],
  async handler(context) {
    let { units } = await context.get(Repository).getSettings()
    return context.render(<UnitsPage editor={context.auth.identity} errors={{}} rows={units} />)
  },
})

/** Its _Uložit_. A refused list comes back with every row as it was typed. */
export const saveUnits = createAction(routes.settings.saveUnits, {
  middleware: [requireAdministrator()],
  handler(context) {
    let rows = readUnitRows(context.formData)
    let result = checkUnitRows(rows)
    if (!result.ok) {
      return context.render(
        <UnitsPage editor={context.auth.identity} errors={result.errors} rows={rows} />,
        { status: 400 },
      )
    }
    let { units } = result
    return saveSettings(context, routes.settings.units.href(), (stored) => ({ ...stored, units }))
  },
})
