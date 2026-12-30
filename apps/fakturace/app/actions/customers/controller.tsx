import type { PersonNames } from '@vednemesicnik/server-kit/person-names.server.ts'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import {
  emptyCustomerFormValues,
  noCustomerErrors,
  readCustomerForm,
  toCustomerFormValues,
  validateCustomerForm,
} from '../../domain/customer-form.ts'
import type { Customer, CustomerId, CustomerSummary } from '../../domain/customer.ts'
import { averageDaysToPay, hasIco, summariseCustomer } from '../../domain/customer.ts'
import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { isOverdue, organisationName } from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import type { RecurrenceFormValues } from '../../domain/recurrence-form.ts'
import {
  createEmptyRecurrenceItem,
  emptyRecurrenceFormValues,
  noRecurrenceErrors,
  readRecurrenceForm,
  recurrenceFormValuesFromInvoice,
  recurrenceSources,
  toRecurrenceFormValues,
  validateRecurrenceForm,
} from '../../domain/recurrence-form.ts'
import type { RecurrencePlan } from '../../domain/recurrence.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { QuestionSurface } from '../../ui/question-surface/component.tsx'
import { CustomerDetailPage } from './customer-detail.tsx'
import { CustomerDetailsPage, deleteQuestion } from './customer-details.tsx'
import { CustomerFormPage } from './customer-form.tsx'
import type { CustomerFilter } from './customer-list.tsx'
import { CustomerListPage } from './customer-list.tsx'
import { RecurrencePage } from './recurrence-page.tsx'
import { RecurrenceStartPage } from './recurrence-start-page.tsx'

/**
 * The customers section.
 *
 * Reads go through the summaries the repository builds, because every figure on the
 * list spans a customer's whole invoice history and computing them here would mean
 * pulling the entire table into memory on every page view.
 */

function notFound(): Response {
  return new Response('Odběratel neexistuje.', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    status: 404,
  })
}

function toRule(id: string, planId: string): Response {
  return redirect(routes.customers.recurrenceRule.href({ id, planId }), 303)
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
  orgName: string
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
    orgName: organisationName(settings),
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

function readFilter(value: string | null): CustomerFilter {
  return value === 'owing' || value === 'with-ico' || value === 'without-ico' ? value : 'all'
}

/** Case- and accent-insensitive substring search — "prikladov" finds "Příkladov". */
const SEARCH_COLLATOR = new Intl.Collator('cs', { sensitivity: 'base', usage: 'search' })

function includesLoosely(haystack: string, needle: string): boolean {
  let length = needle.length
  for (let start = 0; start + length <= haystack.length; start += 1) {
    if (SEARCH_COLLATOR.compare(haystack.slice(start, start + length), needle) === 0) return true
  }

  return false
}

function matchesQuery(summary: CustomerSummary, query: string): boolean {
  if (query === '') return true

  let { customer } = summary
  return (
    includesLoosely(customer.name, query) ||
    includesLoosely(customer.identificationNumber, query) ||
    includesLoosely(customer.email, query)
  )
}

function matchesFilter(summary: CustomerSummary, filter: CustomerFilter): boolean {
  if (filter === 'owing') return summary.outstanding > 0
  if (filter === 'with-ico') return hasIco(summary.customer)
  if (filter === 'without-ico') return !hasIco(summary.customer)
  return true
}

export default createController(routes.customers, {
  middleware: [requireMember()],
  actions: {
    async archive(context) {
      let repository = context.get(Repository)
      let customer = await repository.getCustomer(context.params.id)
      if (customer === null) return notFound()

      // A customer with invoices is never deleted — the documents have to stay
      // findable — so archiving is the only way to get one out of the pickers.
      await repository.setCustomerArchived(
        customer.id,
        context.formData.get('archived') === 'true',
        authorOf(context.auth.identity),
      )

      // Archiving is offered from the edit page and from Údaje, and both are about the
      // record rather than about a tab — so the reading of it is where this lands.
      return redirect(routes.customers.details.href({ id: customer.id }), 303)
    },

    async create(context) {
      let repository = context.get(Repository)
      let settings = await repository.getSettings()

      let values = readCustomerForm(context.formData)
      let result = validateCustomerForm(values)

      if (!result.ok) {
        return context.render(
          <CustomerFormPage
            editor={context.auth.identity}
            errors={result.errors}
            orgName={organisationName(settings)}
            today={today()}
            values={values}
          />,
          { status: 400 },
        )
      }

      let customer = await repository.createCustomer(result.draft, authorOf(context.auth.identity))
      return redirect(routes.customers.detail.href({ id: customer.id }), 303)
    },

    async detail(context) {
      let repository = context.get(Repository)
      let customer = await repository.getCustomer(context.params.id)
      if (customer === null) return notFound()

      let reference = today()
      let [settings, invoices, plans] = await Promise.all([
        repository.getSettings(),
        repository.listInvoicesForCustomer(customer.id),
        repository.listCustomerRecurrencePlans(customer.id),
      ])

      return context.render(
        <CustomerDetailPage
          averageDaysToPay={averageDaysToPay(invoices)}
          customer={customer}
          editor={context.auth.identity}
          invoices={invoices}
          orgName={organisationName(settings)}
          plans={plans}
          summary={summariseCustomer(customer, invoices, reference.year, reference)}
          today={reference}
        />,
      )
    },

    /*
     * The recurrence tab. `rule` is optional: with none the first plan is shown, which is
     * what "open the section" should mean when a customer has one rule and no notion of
     * choosing between them.
     *
     * A customer with no rules is asked the question instead. That is `1f` — the empty
     * state of this tab *is* the chooser, rather than a page whose only content is a button
     * leading to one.
     */
    async recurrence(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return notFound()

      if (page.plans.length === 0 && !page.customer.archived) {
        return context.render(
          <RecurrenceStartPage
            candidates={await sourcesFor(repository, page.customer.id, '')}
            customer={page.customer}
            editor={context.auth.identity}
            orgName={page.orgName}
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
          orgName={page.orgName}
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

    async recurrenceRule(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return notFound()

      let selected = page.plans.find((plan) => plan.id === context.params.planId)
      if (selected === undefined) {
        return redirect(routes.customers.recurrence.href({ id: page.customer.id }), 303)
      }

      return context.render(
        <RecurrencePage
          customer={page.customer}
          editor={context.auth.identity}
          errors={noRecurrenceErrors()}
          orgName={page.orgName}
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
    async recurrenceNew(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return notFound()
      if (page.customer.archived) {
        return redirect(routes.customers.recurrence.href({ id: page.customer.id }), 303)
      }

      return context.render(
        <RecurrenceStartPage
          candidates={await sourcesFor(repository, page.customer.id, '')}
          customer={page.customer}
          editor={context.auth.identity}
          orgName={page.orgName}
          picking={false}
          plans={page.plans}
          query={''}
          today={today()}
        />,
      )
    },

    /** The same question with the picker open over it — `1g`. */
    async recurrencePick(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return notFound()
      if (page.customer.archived) {
        return redirect(routes.customers.recurrence.href({ id: page.customer.id }), 303)
      }

      let query = (context.url.searchParams.get('q') ?? '').trim()

      return context.render(
        <RecurrenceStartPage
          candidates={await sourcesFor(repository, page.customer.id, query)}
          customer={page.customer}
          editor={context.auth.identity}
          orgName={page.orgName}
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
    async recurrenceBlank(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return notFound()
      if (page.customer.archived) {
        return redirect(routes.customers.recurrence.href({ id: page.customer.id }), 303)
      }

      return context.render(
        <RecurrencePage
          customer={page.customer}
          editor={context.auth.identity}
          errors={noRecurrenceErrors()}
          orgName={page.orgName}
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
    async recurrenceFromInvoice(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return notFound()
      if (page.customer.archived) {
        return redirect(routes.customers.recurrence.href({ id: page.customer.id }), 303)
      }

      let source = await findSource(repository, page.customer.id, context.params.invoiceId)
      if (source === null) {
        return redirect(routes.customers.recurrenceNew.href({ id: page.customer.id }), 303)
      }

      return context.render(
        <RecurrencePage
          customer={page.customer}
          editor={context.auth.identity}
          errors={noRecurrenceErrors()}
          orgName={page.orgName}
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

    async recurrenceCreate(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return notFound()
      if (page.customer.archived) {
        return redirect(routes.customers.recurrence.href({ id: page.customer.id }), 303)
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
            orgName={page.orgName}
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
            orgName={page.orgName}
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

    async recurrenceUpdate(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return notFound()

      let selected = page.plans.find((plan) => plan.id === context.params.planId)
      if (selected === undefined) {
        return redirect(routes.customers.recurrence.href({ id: page.customer.id }), 303)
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
            orgName={page.orgName}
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
            orgName={page.orgName}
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
    async recurrenceDelete(context) {
      let repository = context.get(Repository)
      await repository.deleteRecurrencePlan(context.params.planId)

      return redirect(routes.customers.recurrence.href({ id: context.params.id }), 303)
    },

    async recurrencePause(context) {
      let repository = context.get(Repository)
      await repository.pauseRecurrence(context.params.planId, authorOf(context.auth.identity))

      return toRule(context.params.id, context.params.planId)
    },

    async recurrenceResume(context) {
      let repository = context.get(Repository)
      await repository.resumeRecurrence(context.params.planId, authorOf(context.auth.identity))

      return toRule(context.params.id, context.params.planId)
    },

    async recurrenceEnd(context) {
      let repository = context.get(Repository)
      await repository.endRecurrence(context.params.planId, authorOf(context.auth.identity))

      return toRule(context.params.id, context.params.planId)
    },

    /** The record as it reads — `1l`. The tab strip's Údaje lands here. */
    async details(context) {
      let repository = context.get(Repository)
      let page = await loadRecurrence(context, repository)
      if (page === null) return notFound()

      return context.render(
        <CustomerDetailsPage
          customer={page.customer}
          editor={context.auth.identity}
          orgName={page.orgName}
          personNames={page.personNames}
          plans={page.plans}
        />,
      )
    },

    /**
     * The question *Smazat* asks, at the address its answer posts to.
     *
     * `10a` (90 Adresy a routování) gives the act its own path, and this is the page a browser
     * running no script reaches there. Three of the four answers refuse, so the trail's last
     * crumb is the act and not the outcome — *Odběratelé / Jméno / Smazat*.
     */
    async askDelete(context) {
      let repository = context.get(Repository)
      let customer = await repository.getCustomer(context.params.id)
      if (customer === null) return notFound()

      let reference = today()
      let [settings, plans, invoices] = await Promise.all([
        repository.getSettings(),
        repository.listCustomerRecurrencePlans(customer.id),
        repository.listInvoicesForCustomer(customer.id),
      ])
      let summary = summariseCustomer(customer, invoices, reference.year, reference)
      let details = routes.customers.details.href({ id: customer.id })

      return context.render(
        <QuestionSurface
          breadcrumbs={[
            { href: routes.customers.index.href(), label: 'Odběratelé' },
            { href: details, label: customer.name },
            { label: 'Smazat' },
          ]}
          closeHref={details}
          editor={context.auth.identity}
          orgName={organisationName(settings)}
          question={deleteQuestion({
            customer,
            invoiceCount: invoices.length,
            outstanding: summary.outstanding,
            overdueCount: invoices.filter((invoice) => isOverdue(invoice, reference)).length,
            plans,
            today: reference,
          })}
          section="customers"
        />,
      )
    },

    /*
     * Only ever a customer nobody billed. The repository refuses the rest from its own
     * side, so a stale screen or a hand-made POST gets the same answer as the button does.
     */
    async delete(context) {
      let repository = context.get(Repository)
      await repository.deleteCustomer(context.params.id)

      return redirect(routes.customers.index.href(), 303)
    },

    async edit(context) {
      let repository = context.get(Repository)
      let customer = await repository.getCustomer(context.params.id)
      if (customer === null) return notFound()

      let reference = today()
      let [settings, invoices, plans] = await Promise.all([
        repository.getSettings(),
        repository.listInvoicesForCustomer(customer.id),
        repository.listCustomerRecurrencePlans(customer.id),
      ])

      return context.render(
        <CustomerFormPage
          customer={customer}
          editor={context.auth.identity}
          errors={noCustomerErrors()}
          orgName={organisationName(settings)}
          plans={plans}
          summary={summariseCustomer(customer, invoices, reference.year, reference)}
          today={today()}
          values={toCustomerFormValues(customer)}
        />,
      )
    },

    async index(context) {
      let repository = context.get(Repository)
      let reference = today()

      let [settings, all] = await Promise.all([
        repository.getSettings(),
        repository.listCustomerSummaries(reference.year, reference),
      ])

      let filter = readFilter(context.url.searchParams.get('filter'))
      let query = (context.url.searchParams.get('q') ?? '').trim()

      let summaries = all.filter(
        (summary) => matchesFilter(summary, filter) && matchesQuery(summary, query),
      )

      // Totals span everyone, not what the filter left behind — they are the state
      // of the association's receivables and must not move when someone searches.
      return context.render(
        <CustomerListPage
          editor={context.auth.identity}
          filter={filter}
          orgName={organisationName(settings)}
          query={query}
          summaries={summaries}
          totalInvoiceCount={all.reduce((sum, summary) => sum + summary.invoiceCount, 0)}
          totalInvoiced={all.reduce((sum, summary) => sum + (summary.invoicedThisYear ?? 0), 0)}
          totalOutstanding={all.reduce((sum, summary) => sum + summary.outstanding, 0)}
          totalOwing={all.filter((summary) => summary.outstanding > 0).length}
          totalRecords={all.length}
          year={reference.year}
        />,
      )
    },

    async new(context) {
      let settings = await context.get(Repository).getSettings()

      return context.render(
        <CustomerFormPage
          editor={context.auth.identity}
          errors={noCustomerErrors()}
          orgName={organisationName(settings)}
          today={today()}
          values={emptyCustomerFormValues()}
        />,
      )
    },

    async update(context) {
      let repository = context.get(Repository)
      let customer = await repository.getCustomer(context.params.id)
      if (customer === null) return notFound()

      let settings = await repository.getSettings()
      let values = readCustomerForm(context.formData)
      let result = validateCustomerForm(values)

      if (!result.ok) {
        let reference = today()
        let [invoices, plans] = await Promise.all([
          repository.listInvoicesForCustomer(customer.id),
          repository.listCustomerRecurrencePlans(customer.id),
        ])

        return context.render(
          <CustomerFormPage
            customer={customer}
            editor={context.auth.identity}
            errors={result.errors}
            orgName={organisationName(settings)}
            plans={plans}
            summary={summariseCustomer(customer, invoices, reference.year, reference)}
            today={today()}
            values={values}
          />,
          { status: 400 },
        )
      }

      await repository.updateCustomer(customer.id, result.draft, authorOf(context.auth.identity))
      // Back to the reading, not to the overview: `1m` is reached from `1l` and returns
      // there, so the change lands in front of the person who made it.
      return redirect(routes.customers.details.href({ id: customer.id }), 303)
    },
  },
})
