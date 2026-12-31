import { createAction } from 'remix/router'

import type { Customer } from '../../domain/customer.ts'
import { today } from '../../domain/dates.ts'
import {
  buildInvoiceDraft,
  checkInvoiceForm,
  createEmptyFormValues,
  hasErrors,
  listSaveBlockerProblems,
  noErrors,
  readInvoiceForm,
} from '../../domain/invoice-form.ts'
import { Documents } from '../../middleware/documents.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Registry } from '../../middleware/registry.server.ts'
import { Repository } from '../../middleware/repository.server.ts'
import { Signatures } from '../../middleware/signatures.server.ts'
import { routes } from '../../routes.ts'
import { AUTOSAVE_INTENT } from '../../ui/invoice-actions.ts'
import { saved } from './autosave-answer.ts'
import { SAVE_AND_PREVIEW, applyNonSavingIntent } from './form-intents.ts'
import { InvoiceFormPage } from './invoice-form.tsx'
import { toDetail, toPreview } from './invoice-redirects.ts'
import { issueIntent, remembersDelivery } from './issue-answer.ts'
import { blockingIssueValues } from './issue-problems.ts'
import { orderNumbersFor } from './order-numbers.ts'
import { performIssue } from './perform-issue.ts'

export const showNewInvoice = createAction(routes.invoices.new, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let [settings, customers] = await Promise.all([
      repository.getSettings(),
      repository.listCustomers(),
    ])

    // "Nová faktura" from a customer's page arrives with them already chosen.
    let requested = context.url.searchParams.get('customer')
    let customer: Customer | undefined =
      requested === null
        ? undefined
        : (customers.find((candidate) => candidate.id === requested) ?? undefined)

    return context.render(
      <InvoiceFormPage
        customers={customers}
        orderNumbers={await orderNumbersFor(repository, customer?.id ?? '')}
        editor={context.auth.identity}
        errors={noErrors()}
        missing={[]}
        blockers={[]}
        phase="opened"
        units={settings.units}
        values={createEmptyFormValues(today(), settings, customer)}
      />,
    )
  },
})

export const createInvoice = createAction(routes.invoices.create, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let [settings, customers] = await Promise.all([
      repository.getSettings(),
      repository.listCustomers(),
    ])

    let values = readInvoiceForm(context.formData, settings.units)
    let intent = String(context.formData.get('intent') ?? '')

    let redraw = await applyNonSavingIntent(
      intent,
      values,
      customers,
      context.get(Registry),
      settings.units,
    )

    if (redraw !== null) {
      return context.render(
        <InvoiceFormPage
          customers={customers}
          orderNumbers={await orderNumbersFor(repository, values.customerId)}
          editor={context.auth.identity}
          errors={redraw.errors ?? noErrors()}
          missing={[]}
          blockers={[]}
          phase="opened"
          registry={redraw.registry}
          units={settings.units}
          values={redraw.values}
        />,
      )
    }

    /*
     * `9c`: *"Koncept se uloží i s chybami — vystavení je zamčené, dokud nejsou
     * opravené."* So the errors are collected and do not stop the save; what stops it is
     * only a value that cannot be a row at all, which is `buildInvoiceDraft`'s question.
     * The rest is `assertIssuable`'s, at the moment they are for.
     *
     * `Náhled` keeps the whole rule set, and `6d` states it as the exception it
     * is: *"náhled se otevře jen formuláři, který projde validací — neprojde-li, vrací se
     * souhrn chyb a neuloží se nic; koncept s chybami ukládá Uložit jako koncept."* The
     * screen it opens is a doklad, and one drawn out of holes is a doklad nobody holds.
     */
    let errors = checkInvoiceForm(values, settings, context.auth.identity)
    let draft = buildInvoiceDraft(values, settings)

    /*
     * The form writing itself, and the first write is what brings the koncept into being —
     * *„první zápis u nové faktury přichází s první zapsanou hodnotou"* (`5e`). It answers
     * before the refusal block below, because that block draws a screen and this caller is
     * not looking at one; the only thing that can stop it is a value that cannot be a row.
     */
    if (intent === AUTOSAVE_INTENT) {
      if (draft === null) return new Response(null, { status: 400 })

      let written = await repository.createDraft(draft, context.auth.identity)
      return saved(written.id)
    }

    /*
     * `5d`'s act, refused **before** anything is written. The doklad's own `Vystavit` can
     * refuse afterwards because the koncept it refuses for already exists; from an unsaved
     * form the same order would leave a draft behind on every press that came too early.
     */
    let landing = issueIntent(intent, context.formData)
    let picked = customers.find((customer) => customer.id === values.customerId) ?? null
    let refusals =
      landing === null ? [] : blockingIssueValues(values, picked, settings, context.auth.identity)

    if (
      draft === null ||
      (intent === SAVE_AND_PREVIEW && hasErrors(errors)) ||
      refusals.length > 0
    ) {
      return context.render(
        <InvoiceFormPage
          blockers={refusals.length > 0 ? refusals : listSaveBlockerProblems(values, settings)}
          customers={customers}
          orderNumbers={await orderNumbersFor(repository, values.customerId)}
          editor={context.auth.identity}
          errors={errors}
          missing={[]}
          phase={refusals.length > 0 ? 'refused-issue' : 'refused-save'}
          units={settings.units}
          values={values}
        />,
        { status: 400 },
      )
    }

    let invoice = await repository.createDraft(draft, context.auth.identity)

    /* One POST that saves and issues, because a koncept is a koncept whether or not it has been saved — and the
       reason the draft is written first regardless: `issueInvoice` moves a stored row. */
    if (landing !== null) {
      return await performIssue({
        customer: picked,
        identity: context.auth.identity,
        invoice,
        landing,
        pdf: context.get(Documents),
        remembers: remembersDelivery(context.formData),
        repository,
        signatures: context.get(Signatures),
      })
    }

    /*
     * `Náhled` is one act and the button names it — the saving underneath is the machine's
     * and goes unmentioned (`5e`). The row above is that save; this is where it lands, and
     * the validation guard is what makes the promise keepable: a form that does not pass
     * never reaches the screen.
     */
    return intent === SAVE_AND_PREVIEW ? toPreview(invoice) : toDetail(invoice)
  },
})
