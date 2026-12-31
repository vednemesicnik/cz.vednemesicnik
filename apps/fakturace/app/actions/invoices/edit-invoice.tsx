import { createAction } from 'remix/router'

import { repositoryError } from '../../data/invoice-repository.ts'
import { currentVersion } from '../../domain/document-version.ts'
import { hasEditSinceFiled } from '../../domain/invoice-diff.ts'
import {
  buildInvoiceDraft,
  checkInvoiceForm,
  hasErrors,
  listSaveBlockerProblems,
  noErrors,
  readInvoiceForm,
  toFormValues,
} from '../../domain/invoice-form.ts'
import { editMode } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { Documents } from '../../middleware/documents.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Registry } from '../../middleware/registry.server.ts'
import { Repository } from '../../middleware/repository.server.ts'
import { Signatures } from '../../middleware/signatures.server.ts'
import { routes } from '../../routes.ts'
import { AUTOSAVE_INTENT } from '../../ui/invoice-actions.ts'
import { saved } from './autosave-answer.ts'
import { fileInvoiceDocument } from './document-filing.ts'
import { SAVE_AND_PREVIEW, applyNonSavingIntent } from './form-intents.ts'
import { renderInvoiceDocumentHtml } from './invoice-document.server.tsx'
import { InvoiceFormPage } from './invoice-form.tsx'
import { invoiceNotFound } from './invoice-not-found.ts'
import { toDetail, toPreview } from './invoice-redirects.ts'
import { issueIntent, remembersDelivery } from './issue-answer.ts'
import { blockingIssue, blockingIssueValues } from './issue-problems.ts'
import { orderNumbersFor } from './order-numbers.ts'
import { performIssue } from './perform-issue.ts'

export const showInvoiceForm = createAction(routes.invoices.edit, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let [settings, customers, customer] = await Promise.all([
      repository.getSettings(),
      repository.listCustomers(),
      invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
    ])

    /*
     * The form says what the record says. *Upravit* is pressed from under the doklad's
     * band, and a screen that then drew nothing would answer the sentence that sent the
     * reader here with silence — *„pás patří záznamu a jde s ním na každou obrazovku, kde
     * ten záznam je"* (`9c/7`, 19. 8. 2026).
     *
     * `blockers` stays empty: nothing was refused, and the summary names an act.
     */
    let values = toFormValues(invoice)

    return context.render(
      <InvoiceFormPage
        customers={customers}
        orderNumbers={await orderNumbersFor(repository, invoice.customerId ?? '')}
        editor={context.auth.identity}
        errors={checkInvoiceForm(values, settings, context.auth.identity)}
        invoice={invoice}
        missing={blockingIssue(invoice, customer, settings, context.auth.identity)}
        blockers={[]}
        phase="opened"
        units={settings.units}
        values={values}
      />,
    )
  },
})

export const updateInvoice = createAction(routes.invoices.update, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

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
          invoice={invoice}
          registry={redraw.registry}
          units={settings.units}
          values={redraw.values}
        />,
      )
    }

    // An invoice the customer already holds is not edited — see `editMode`. The
    // repository refuses it too; this is the readable half of the same rule.
    if (editMode(invoice) === 'locked') {
      throw repositoryError(
        `Faktura č. ${invoice.number ?? ''} už odešla odběrateli. Opravit ji lze jen stornem a novou fakturou.`,
      )
    }

    let errors = checkInvoiceForm(values, settings, context.auth.identity)
    let draft = buildInvoiceDraft(values, settings)

    /*
     * The koncept writing itself, and **only** a koncept: on anything already issued a save
     * files a new document version and writes `edited` into the history, so a write per field
     * left would be a version per field. That screen is caught by `5f`'s dialog instead, and
     * the status is checked here rather than trusted from the browser.
     */
    if (intent === AUTOSAVE_INTENT) {
      if (invoice.status !== 'draft') return new Response(null, { status: 409 })
      if (draft === null) return new Response(null, { status: 400 })

      await repository.updateInvoice(invoice.id, draft, authorOf(context.auth.identity))
      return saved(invoice.id)
    }

    /*
     * The same two rules as `create` — `9c` for the draft, `6d` for the preview — and one
     * more that only an edit can meet: what `9c` permits, it permits a **koncept**. An
     * invoice already issued is not one, and `5b` re-files its PDF on every save, so an
     * edit that got through half-written would put the holes in the customer's hands.
     */
    /* The same act as on the doklad, refused on the same list — `blockingIssue` reaches it
       through `toFormValues`, and here the values are already in hand. */
    let landing = issueIntent(intent, context.formData)
    let picked = customers.find((customer) => customer.id === values.customerId) ?? null
    let refusals =
      landing === null ? [] : blockingIssueValues(values, picked, settings, context.auth.identity)

    if (
      draft === null ||
      refusals.length > 0 ||
      (hasErrors(errors) && (intent === SAVE_AND_PREVIEW || invoice.status !== 'draft'))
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
          invoice={invoice}
          units={settings.units}
          values={values}
        />,
        { status: 400 },
      )
    }

    let by = authorOf(context.auth.identity)
    let updated = await repository.updateInvoice(invoice.id, draft, by)

    /* The saved koncept's own `Vystavit a …`, which is the same button the unsaved form
       carries — one act with one home per surface, whatever state the koncept is in. */
    if (landing !== null) {
      return await performIssue({
        customer: picked,
        identity: context.auth.identity,
        invoice: updated,
        landing,
        pdf: context.get(Documents),
        remembers: remembersDelivery(context.formData),
        repository,
        signatures: context.get(Signatures),
      })
    }

    /*
     * A save that changed what the document prints files a new version, and one that did
     * not files none — which is exactly what the band above the form promises, condition and
     * all: *„Pokud se změnily údaje na dokladu, uložením vznikne jeho nová verze."* (`5b`,
     * `5c`). A document whose figures no longer match the invoice is the
     * one thing a re-render prevents, and `5c` needs the older version to stay filed beside
     * the new one — which it does, because nothing here overwrites.
     *
     * Only for something already issued. A draft has no number to name a file after,
     * which is why `applyDocumentVersion` refuses one outright.
     *
     * A converter that is down leaves the edit saved and the document stale, and says
     * so. That is worse than it sounds only if nobody reads the error: the customer
     * still holds the old version, which is exactly what "K opravě" means, and the way
     * out is to save again — the filed snapshot still differs, so that save files it.
     */
    let filedVersion = currentVersion(updated.versions)
    if (
      updated.status !== 'draft' &&
      (filedVersion === null || hasEditSinceFiled(updated, filedVersion.snapshot))
    ) {
      let filed = await fileInvoiceDocument({
        by,
        invoice: updated,
        pdf: context.get(Documents),
        renderHtml: (printed) => renderInvoiceDocumentHtml(printed, context.get(Signatures)),
      })
      updated = await repository.recordDocumentVersion(updated.id, filed, by)
    }

    /* `5f`'s dialog saves without wanting a page, and needs an answer that a redirect to the
       sign-in cannot be taken for. */
    if (context.request.headers.get('Accept')?.includes('application/json') === true) {
      return new Response(null, { status: 204 })
    }

    /*
     * The preview comes after the re-file, not instead of it: `6d` puts `Stáhnout PDF`
     * on the bar of a just-corrected invoice precisely because the sheet on screen and
     * the filed document are then the same thing.
     */
    return intent === SAVE_AND_PREVIEW ? toPreview(updated) : toDetail(updated)
  },
})
