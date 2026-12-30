import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

import type { InvoiceRepository } from '../../../data/invoice-repository.ts'
import type { Customer, CustomerId } from '../../../domain/customer.ts'
import { today } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { authorOf } from '../../../domain/person.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import type { RecurrenceFormValues } from '../../../domain/recurrence-form.ts'
import {
  createEmptyRecurrenceItem,
  emptyRecurrenceFormValues,
  noRecurrenceErrors,
  readRecurrenceForm,
  recurrenceFormValuesFromInvoice,
  recurrenceSources,
  toRecurrenceFormValues,
  validateRecurrenceForm,
} from '../../../domain/recurrence-form.ts'
import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import { requireMember } from '../../../middleware/member.server.tsx'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import { includesLoosely } from '../../loose-search.ts'
import { customerNotFound } from '../customer-not-found.ts'
import { RecurrencePage } from './recurrence-page.tsx'
import { RecurrenceStartPage } from './recurrence-start-page.tsx'

function toRule(id: string, planId: string): Response {
  return redirect(routes.customers.recurrence.rule.href({ id, planId }), 303)
}

const REMOVE_ITEM_PREFIX = 'remove-item:'
const MARK_PREFIX = 'mark:'

/**
 * The three intents that change the form without saving it, or null when the press really
 * was a save.
 *
 * All three are what the hydrated island does locally; this is the same work done on the
 * server for a page that never ran any script. `mark:` lands on the first line because
 * that is the only row a page without a caret can name — see the island for why that is
 * the honest answer rather than a lost feature.
 */
function applyRowIntent(intent: string, values: RecurrenceFormValues): RecurrenceFormValues | null {
  if (intent === 'add-item') {
    return { ...values, items: [...values.items, createEmptyRecurrenceItem()] }
  }

  if (intent.startsWith(REMOVE_ITEM_PREFIX)) {
    let index = Number(intent.slice(REMOVE_ITEM_PREFIX.length))
    if (!Number.isInteger(index) || index < 0 || index >= values.items.length) return values

    let items = values.items.filter((_row, position) => position !== index)
    return { ...values, items: items.length === 0 ? [createEmptyRecurrenceItem()] : items }
  }

  if (intent.startsWith(MARK_PREFIX)) {
    let mark = `{${intent.slice(MARK_PREFIX.length)}}`
    let [first = createEmptyRecurrenceItem(), ...rest] = values.items

    return {
      ...values,
      items: [{ ...first, description: `${first.description}${mark}` }, ...rest],
    }
  }

  return null
}

type RecurrenceContext = {
  customer: Customer
  personNames: PersonNames
  plans: RecurrencePlan[]
  /** The MJ column's offer, the same list the invoice form gets. */
  units: string[]
}

/** The customer, their rules and the org name — what every screen in this tab needs. */
async function loadRecurrence(
  context: { params: { id: string } },
  repository: InvoiceRepository,
): Promise<RecurrenceContext | null> {
  let customer = await repository.getCustomer(context.params.id)
  if (customer === null) return null

  let [settings, plans] = await Promise.all([
    repository.getSettings(),
    repository.listCustomerRecurrencePlans(customer.id),
  ])
  let personNames = await repository.getPersonNames()

  return {
    customer,
    personNames,
    plans,
    units: settings.units,
  }
}

/**
 * The rule as a form, or null when it is a record instead.
 *
 * An ended rule is history — *"neaktivní pravidlo je historie, ne formulář"* — and so is
 * every rule of a customer in the archive, which `1k` says in as many words: readable, not
 * editable, until they come back.
 */
function editableValues(
  customer: Customer,
  plan: RecurrencePlan | null,
): RecurrenceFormValues | null {
  if (plan === null || plan.ended !== null || customer.archived) return null

  return toRecurrenceFormValues(plan)
}

/**
 * One of this customer's invoices that a rule may stand on, or null.
 *
 * Three refusals in one, and each of them matters: an invoice belonging to somebody else
 * would copy a stranger's lines onto this customer's rule, a cancelled one or a draft would
 * copy content that never applied to anybody, and an id for nothing at all is a link
 * somebody kept after the document went.
 */
async function findSource(
  repository: InvoiceRepository,
  customerId: CustomerId,
  invoiceId: string,
): Promise<Invoice | null> {
  if (invoiceId === '') return null

  let invoices = await repository.listInvoicesForCustomer(customerId)
  return recurrenceSources(invoices).find((invoice) => invoice.id === invoiceId) ?? null
}

/** The invoices the chooser offers, newest first, narrowed by the picker's search box. */
async function sourcesFor(
  repository: InvoiceRepository,
  customerId: CustomerId,
  query: string,
): Promise<Invoice[]> {
  let invoices = await repository.listInvoicesForCustomer(customerId)
  return recurrenceSources(invoices).filter((invoice) => invoiceMatches(invoice, query))
}

/** Does an invoice answer what was typed into the picker's search box? */
function invoiceMatches(invoice: Invoice, query: string): boolean {
  if (query === '') return true

  return (
    includesLoosely(invoice.number ?? '', query) ||
    includesLoosely(formatAmountWithCurrency(invoice.total), query) ||
    invoice.items.some((item) => includesLoosely(item.description, query))
  )
}

/** _Opakování_, the standing orders of one customer (`1f`–`1k`). */
export default createController(routes.customers.recurrence, {
  middleware: [requireMember()],
  actions: {
    /*
     * The recurrence tab. `rule` is optional: with none the first plan is shown, which is
     * what "open the section" should mean when a customer has one rule and no notion of
     * choosing between them.
     *
     * A customer with no rules is asked the question instead. That is `1f` — the empty
     * state of this tab *is* the chooser, rather than a page whose only content is a button
     * leading to one.
     */
    async index(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return customerNotFound()

      if (page.plans.length === 0 && !page.customer.archived) {
        return context.render(
          <RecurrenceStartPage
            candidates={await sourcesFor(repository, page.customer.id, '')}
            customer={page.customer}
            editor={context.auth.identity}
            picking={false}
            plans={page.plans}
            query={''}
            today={today()}
          />,
        )
      }

      let selected = page.plans[0] ?? null

      return context.render(
        <RecurrencePage
          customer={page.customer}
          editor={context.auth.identity}
          errors={noRecurrenceErrors()}
          personNames={page.personNames}
          units={page.units}
          plans={page.plans}
          selected={selected}
          source={null}
          today={today()}
          values={editableValues(page.customer, selected)}
        />,
      )
    },

    async rule(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return customerNotFound()

      let selected = page.plans.find((plan) => plan.id === context.params.planId)
      if (selected === undefined) {
        return redirect(routes.customers.recurrence.index.href({ id: page.customer.id }), 303)
      }

      return context.render(
        <RecurrencePage
          customer={page.customer}
          editor={context.auth.identity}
          errors={noRecurrenceErrors()}
          personNames={page.personNames}
          units={page.units}
          plans={page.plans}
          selected={selected}
          source={null}
          today={today()}
          values={editableValues(page.customer, selected)}
        />,
      )
    },

    /** The question — `1f`. Reached from "Nové opakování" beside the panel of rules. */
    async new(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return customerNotFound()
      if (page.customer.archived) {
        return redirect(routes.customers.recurrence.index.href({ id: page.customer.id }), 303)
      }

      return context.render(
        <RecurrenceStartPage
          candidates={await sourcesFor(repository, page.customer.id, '')}
          customer={page.customer}
          editor={context.auth.identity}
          picking={false}
          plans={page.plans}
          query={''}
          today={today()}
        />,
      )
    },

    /** The same question with the picker open over it — `1g`. */
    async pick(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return customerNotFound()
      if (page.customer.archived) {
        return redirect(routes.customers.recurrence.index.href({ id: page.customer.id }), 303)
      }

      let query = (context.url.searchParams.get('q') ?? '').trim()

      return context.render(
        <RecurrenceStartPage
          candidates={await sourcesFor(repository, page.customer.id, query)}
          customer={page.customer}
          editor={context.auth.identity}
          picking={true}
          plans={page.plans}
          query={query}
          today={today()}
        />,
      )
    },

    /*
     * A rule written from nothing — the design's *"Napsat položky ručně"*, for the standing
     * order whose first invoice does not exist yet. It has no id, so it is not in the
     * panel's list; the page puts it there itself, tagged "neuloženo", which `1h` insists on
     * in three places so that nobody leaves believing the invoices have started.
     */
    async blank(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return customerNotFound()
      if (page.customer.archived) {
        return redirect(routes.customers.recurrence.index.href({ id: page.customer.id }), 303)
      }

      return context.render(
        <RecurrencePage
          customer={page.customer}
          editor={context.auth.identity}
          errors={noRecurrenceErrors()}
          personNames={page.personNames}
          units={page.units}
          plans={page.plans}
          selected={null}
          source={null}
          today={today()}
          values={emptyRecurrenceFormValues()}
        />,
      )
    },

    /*
     * The unsaved draft an invoice becomes — `1h`.
     *
     * A copy taken here and now, with nothing linking the two afterwards. The invoice has to
     * be one of this customer's and one a rule may stand on; anything else and the address
     * is answering a question about a document that was never on offer.
     */
    async fromInvoice(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return customerNotFound()
      if (page.customer.archived) {
        return redirect(routes.customers.recurrence.index.href({ id: page.customer.id }), 303)
      }

      let source = await findSource(repository, page.customer.id, context.params.invoiceId)
      if (source === null) {
        return redirect(routes.customers.recurrence.new.href({ id: page.customer.id }), 303)
      }

      return context.render(
        <RecurrencePage
          customer={page.customer}
          editor={context.auth.identity}
          errors={noRecurrenceErrors()}
          personNames={page.personNames}
          units={page.units}
          plans={page.plans}
          selected={null}
          source={source}
          today={today()}
          values={recurrenceFormValuesFromInvoice(source)}
        />,
      )
    },

    async create(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return customerNotFound()
      if (page.customer.archived) {
        return redirect(routes.customers.recurrence.index.href({ id: page.customer.id }), 303)
      }

      // Which of the two shapes the press came from, so a refused save comes back as the
      // screen the user was looking at rather than a different one.
      let source = await findSource(
        repository,
        page.customer.id,
        String(context.formData.get('from') ?? ''),
      )

      let intent = String(context.formData.get('intent') ?? '')
      let values = readRecurrenceForm(context.formData)
      let pending = applyRowIntent(intent, values)

      if (pending !== null) {
        return context.render(
          <RecurrencePage
            customer={page.customer}
            editor={context.auth.identity}
            errors={noRecurrenceErrors()}
            personNames={page.personNames}
            units={page.units}
            plans={page.plans}
            selected={null}
            source={source}
            today={today()}
            values={pending}
          />,
        )
      }

      let result = validateRecurrenceForm(values)
      if (!result.ok) {
        return context.render(
          <RecurrencePage
            customer={page.customer}
            editor={context.auth.identity}
            errors={result.errors}
            personNames={page.personNames}
            units={page.units}
            plans={page.plans}
            selected={null}
            source={source}
            today={today()}
            values={values}
          />,
          { status: 400 },
        )
      }

      let plan = await repository.createRecurrencePlan(
        page.customer.id,
        result.draft,
        authorOf(context.auth.identity),
      )
      return toRule(page.customer.id, plan.id)
    },

    async update(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return customerNotFound()

      let selected = page.plans.find((plan) => plan.id === context.params.planId)
      if (selected === undefined) {
        return redirect(routes.customers.recurrence.index.href({ id: page.customer.id }), 303)
      }
      // The panel is a record rather than a form in these two cases, so there is no save
      // to honour — and a hand-made POST must not get one either.
      if (selected.ended !== null || page.customer.archived) {
        return toRule(page.customer.id, selected.id)
      }

      let intent = String(context.formData.get('intent') ?? '')
      let values = readRecurrenceForm(context.formData)
      let pending = applyRowIntent(intent, values)

      if (pending !== null) {
        return context.render(
          <RecurrencePage
            customer={page.customer}
            editor={context.auth.identity}
            errors={noRecurrenceErrors()}
            personNames={page.personNames}
            units={page.units}
            plans={page.plans}
            selected={selected}
            source={null}
            today={today()}
            values={pending}
          />,
        )
      }

      let result = validateRecurrenceForm(values)
      if (!result.ok) {
        return context.render(
          <RecurrencePage
            customer={page.customer}
            editor={context.auth.identity}
            errors={result.errors}
            personNames={page.personNames}
            units={page.units}
            plans={page.plans}
            selected={selected}
            source={null}
            today={today()}
            values={values}
          />,
          { status: 400 },
        )
      }

      await repository.updateRecurrencePlan(
        selected.id,
        result.draft,
        authorOf(context.auth.identity),
      )
      return toRule(page.customer.id, selected.id)
    },

    /*
     * Only a rule that never wrote anything. The repository refuses the rest from its own
     * side; this is the door the button knocks on, and it sends the caller back to the tab
     * because the address they were on has just stopped existing.
     */
    async delete(context) {
      let repository = context.get(Repository)
      await repository.deleteRecurrencePlan(context.params.planId)

      return redirect(routes.customers.recurrence.index.href({ id: context.params.id }), 303)
    },

    async pause(context) {
      let repository = context.get(Repository)
      await repository.pauseRecurrence(context.params.planId, authorOf(context.auth.identity))

      return toRule(context.params.id, context.params.planId)
    },

    async resume(context) {
      let repository = context.get(Repository)
      await repository.resumeRecurrence(context.params.planId, authorOf(context.auth.identity))

      return toRule(context.params.id, context.params.planId)
    },

    async end(context) {
      let repository = context.get(Repository)
      await repository.endRecurrence(context.params.planId, authorOf(context.auth.identity))

      return toRule(context.params.id, context.params.planId)
    },
  },
})
