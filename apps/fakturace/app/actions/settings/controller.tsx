import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { roleLost } from '@vednemesicnik/server-kit/settings-change.server.ts'
import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'

import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import {
  readCodeListsForm,
  toCodeListsFormValues,
  validateCodeListsForm,
} from '../../domain/code-lists-form.ts'
import type { Settings } from '../../domain/invoice.ts'
import { organisationName } from '../../domain/invoice.ts'
import {
  applyEmailForm,
  noSettingsErrors,
  readEmailForm,
  readInvoicingForm,
  readOrganizationForm,
  toSettingsFormValues,
  validateInvoicingForm,
  validateOrganizationForm,
} from '../../domain/public/settings-form.ts'
import { requireAdministrator } from '../../middleware/administrator.server.ts'
import type { Editor } from '../../middleware/auth.server.ts'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '../../ui/toast.tsx'
import { storedPreference, unknownPreference } from '../preference-answer.ts'
import { ChangesPage } from './changes/changes-page.tsx'
import { CodeListsPage } from './code-lists.tsx'
import { EmailPage } from './email.tsx'
import { InvoicingPage } from './invoicing.tsx'
import { OrganizationPage } from './organization.tsx'
import type { RenderSettings } from './render-settings.tsx'

type SaveContext = Parameters<typeof flashToast>[0] & { auth: { identity: Editor } }

/**
 * Stores a section and comes back to it. Only the section's own fields change, on the settings as
 * they stand in the turn that writes them, so what a colleague saved in another section stays.
 *
 * One text for every section that has a button. The fields look identical before and after a save,
 * so without a word there is no telling one from a reload. Which section it was is what the heading
 * says — `9g` keeps the toast from repeating it.
 */
async function save(
  context: SaveContext,
  section: string,
  change: (stored: Settings) => Settings,
): Promise<Response> {
  let { email } = context.auth.identity
  let repository = context.get(Repository) as InvoiceRepository
  let saved = await repository.changeSettings(email, change)
  if (saved === null) return roleLost(context, routes.invoices.index.href())

  flashToast(context, { message: 'Nastavení uloženo' })
  return redirect(section, 303)
}

/**
 * Nastavení: its page (`9a`) and the sections it leads to. Every action is an administrator's; the
 * store checks it again inside the change, so a role lost meanwhile is seen. Connecting the app's
 * account has its own controller and is asked on the way back from Google.
 */
export default function createSettingsController({
  renderSettings,
  settingsChanges,
}: {
  renderSettings: RenderSettings
  settingsChanges: Pick<SettingsChangeStore, 'all'>
}) {
  return createController(routes.settings, {
    middleware: [requireAdministrator()],
    actions: {
      index(context) {
        return renderSettings(context, context.auth.identity)
      },

      async changes(context) {
        let repository = context.get(Repository)
        let changes = await settingsChanges.all()
        let [nameOf, settings] = await Promise.all([
          repository.getPersonNamesByEmail(),
          repository.getSettings(),
        ])
        return context.render(
          <ChangesPage
            changes={changes}
            editor={context.auth.identity}
            nameOf={nameOf}
            orgName={organisationName(settings)}
          />,
        )
      },

      async organization(context) {
        let settings = await context.get(Repository).getSettings()

        return context.render(
          <OrganizationPage
            editor={context.auth.identity}
            errors={noSettingsErrors()}
            orgName={organisationName(settings)}
            values={toSettingsFormValues(settings)}
          />,
        )
      },

      async saveOrganization(context) {
        let current = await context.get(Repository).getSettings()
        let values = readOrganizationForm(context.formData, current)

        let result = validateOrganizationForm(values)
        if (!result.ok) {
          return context.render(
            <OrganizationPage
              editor={context.auth.identity}
              errors={result.errors}
              orgName={organisationName(current)}
              values={values}
            />,
            { status: 400 },
          )
        }

        return save(context, routes.settings.organization.href(), result.change)
      },

      async invoicing(context) {
        let settings = await context.get(Repository).getSettings()

        return context.render(
          <InvoicingPage
            editor={context.auth.identity}
            errors={noSettingsErrors()}
            orgName={organisationName(settings)}
            values={toSettingsFormValues(settings)}
          />,
        )
      },

      async saveInvoicing(context) {
        let repository = context.get(Repository)
        let current = await repository.getSettings()
        let values = readInvoicingForm(context.formData, current)

        let result = validateInvoicingForm(values)
        if (!result.ok) {
          return context.render(
            <InvoicingPage
              editor={context.auth.identity}
              errors={result.errors}
              orgName={organisationName(current)}
              values={values}
            />,
            { status: 400 },
          )
        }

        return save(context, routes.settings.invoicing.href(), result.change)
      },

      async email(context) {
        let settings = await context.get(Repository).getSettings()

        return context.render(
          <EmailPage
            editor={context.auth.identity}
            orgName={organisationName(settings)}
            values={toSettingsFormValues(settings)}
          />,
        )
      },

      async saveEmail(context) {
        return save(context, routes.settings.email.href(), (stored) =>
          applyEmailForm(readEmailForm(context.formData, stored), stored),
        )
      },

      async codeLists(context) {
        let settings = await context.get(Repository).getSettings()

        return context.render(
          <CodeListsPage
            editor={context.auth.identity}
            errors={{}}
            orgName={organisationName(settings)}
            values={toCodeListsFormValues(settings.units)}
          />,
        )
      },

      async saveCodeLists(context) {
        let repository = context.get(Repository)
        let current = await repository.getSettings()
        let values = readCodeListsForm(context.formData)

        let result = validateCodeListsForm(values)
        if (!result.ok) {
          return context.render(
            <CodeListsPage
              editor={context.auth.identity}
              errors={result.errors}
              orgName={organisationName(current)}
              values={values}
            />,
            { status: 400 },
          )
        }

        let { units } = result
        return save(context, routes.settings.codeLists.href(), (stored) => ({ ...stored, units }))
      },

      /**
       * _QR platba_, the one choice here that applies on the click. It validates nothing, so the
       * key it writes under is the only one it takes.
       */
      async preference(context) {
        if (context.formData.get('preference') !== 'qr') return unknownPreference()

        // Anything but an explicit "no" prints the code: a submission that lost the word should not
        // silently turn it off.
        let qrOnInvoice = context.formData.get('value') !== 'no'
        let saved = await context
          .get(Repository)
          .changeSettings(context.auth.identity.email, (stored) => ({
            ...stored,
            invoice: { ...stored.invoice, qrOnInvoice },
          }))
        if (saved === null) return roleLost(context, routes.invoices.index.href())
        return storedPreference(context.request, { back: routes.settings.invoicing.href() })
      },
    },
  })
}
