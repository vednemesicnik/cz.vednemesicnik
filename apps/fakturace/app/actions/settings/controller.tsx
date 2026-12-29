import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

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
import { unsignedIssuingPlans } from '../../domain/recurrence.ts'
import { requireEditor } from '../../middleware/auth.server.ts'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '../../ui/toast.tsx'
import { storedPreference, unknownPreference } from '../preference-answer.ts'
import { CodeListsPage } from './code-lists.tsx'
import { EmailPage } from './email.tsx'
import { HubPage } from './hub.tsx'
import { InvoicingPage } from './invoicing.tsx'
import { OrganizationPage } from './organization.tsx'

/**
 * How many standing orders are writing invoices with no signature strip on them.
 *
 * Zero unless both halves hold — nobody appointed **and** a rule that issues — because the
 * state is only worth saying when it has a consequence. Asked of the repository rather than
 * remembered, since a rule can start issuing without this screen being involved.
 */
async function readUnsignedPlans(
  repository: InvoiceRepository,
  settings: Settings,
): Promise<number> {
  if (settings.signingPersonId !== null) return 0

  return unsignedIssuingPlans(await repository.listRecurrencePlans())
}

/**
 * One text for every section that has a button.
 *
 * The fields look identical before and after a save, so without a word there is no telling
 * one from a reload. Which section it was is what the heading says — `9g` keeps the toast
 * from repeating it, and four sections naming the same act four ways would be four things
 * to keep in step for no gain.
 */
function flashSaved(context: Parameters<typeof flashToast>[0]): void {
  flashToast(context, { message: 'Nastavení uloženo' })
}

export default createController(routes.settings, {
  middleware: [requireEditor()],
  actions: {
    async index(context) {
      let repository = context.get(Repository)
      let settings = await repository.getSettings()

      return context.render(
        <HubPage
          dueDays={settings.invoice.dueDays}
          editor={context.auth.identity}
          nobodySigns={(await readUnsignedPlans(repository, settings)) > 0}
          orgName={organisationName(settings)}
          unitCount={settings.units.length}
        />,
      )
    },

    async organization(context) {
      let repository = context.get(Repository)
      let [people, settings] = await Promise.all([
        repository.listPeople(),
        repository.getSettings(),
      ])

      return context.render(
        <OrganizationPage
          people={people}
          editor={context.auth.identity}
          errors={noSettingsErrors()}
          orgName={organisationName(settings)}
          unsignedPlans={await readUnsignedPlans(repository, settings)}
          values={toSettingsFormValues(settings)}
        />,
      )
    },

    async saveOrganization(context) {
      let repository = context.get(Repository)
      let [people, current] = await Promise.all([repository.listPeople(), repository.getSettings()])
      let values = readOrganizationForm(context.formData, current)

      /* The same list the picker was drawn from decides which id may be stored — read here
           rather than trusted from the body, because a `<select>` is a suggestion. */
      let result = validateOrganizationForm(
        values,
        current,
        people.map((person) => person.id),
      )
      if (!result.ok) {
        return context.render(
          <OrganizationPage
            people={people}
            editor={context.auth.identity}
            errors={result.errors}
            orgName={organisationName(current)}
            unsignedPlans={await readUnsignedPlans(repository, current)}
            values={values}
          />,
          { status: 400 },
        )
      }

      await repository.saveSettings(result.settings)
      flashSaved(context)

      return redirect(routes.settings.organization.href(), 303)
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

      let result = validateInvoicingForm(values, current)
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

      await repository.saveSettings(result.settings)
      flashSaved(context)

      return redirect(routes.settings.invoicing.href(), 303)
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
      let repository = context.get(Repository)
      let current = await repository.getSettings()

      await repository.saveSettings(
        applyEmailForm(readEmailForm(context.formData, current), current),
      )
      flashSaved(context)

      return redirect(routes.settings.email.href(), 303)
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

      await repository.saveSettings({ ...current, units: result.units })
      flashSaved(context)

      return redirect(routes.settings.codeLists.href(), 303)
    },

    /**
     * _QR platba_, the one choice here that applies on the click. It validates nothing, so the
     * key it writes under is the only one it takes.
     */
    async preference(context) {
      if (context.formData.get('preference') !== 'qr') return unknownPreference()

      let repository = context.get(Repository)
      let current = await repository.getSettings()
      await repository.saveSettings({
        ...current,
        // Anything but an explicit "no" prints the code: a submission that lost the word should
        // not silently turn it off.
        invoice: { ...current.invoice, qrOnInvoice: context.formData.get('value') !== 'no' },
      })
      return storedPreference(context.request, { back: routes.settings.invoicing.href() })
    },
  },
})
