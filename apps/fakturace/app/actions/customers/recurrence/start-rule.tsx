import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { css, type Handle, type RemixNode } from 'remix/component'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { today } from '../../../domain/dates.ts'
import { requireMember } from '../../../middleware/member.server.tsx'
import { Repository } from '../../../middleware/repository.server.ts'
import { routes } from '../../../routes.ts'
import type { LayoutEditor } from '../../../ui/layout-editor.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { customerNotFound } from '../customer-not-found.ts'
import { type CustomerRecord, readCustomerRecord } from '../customer-record.ts'
import { RuleStart } from './rule-start.tsx'
import { findSources } from './rule-sources.ts'
import { RulesPage } from './rules-page.tsx'
import { SourcePickerDialog } from './source-picker-dialog.tsx'

/* The gaps of the form's head, so that the title stands still on the way there. */
const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

type RuleStartPageProps = { dialog?: RemixNode; editor: LayoutEditor; record: CustomerRecord }

/**
 * The question what a new rule is built from (`1f`). It stands in the tab while the customer has no
 * rule, and on a page of its own beside the ones that are there.
 */
function RuleStartPage(handle: Handle<RuleStartPageProps>) {
  return () => {
    let {
      dialog,
      editor,
      record: { customer, invoices, plans },
    } = handle.props

    if (plans.length === 0) {
      return (
        <RulesPage
          customer={customer}
          dialog={dialog}
          editor={editor}
          invoices={invoices}
          plans={plans}
          today={today()}
        />
      )
    }

    let title = tied`Nové pravidlo opakování`
    return (
      <Layout dialog={dialog} editor={editor} hasOwnHead section="customers" title={title}>
        <div mix={headStyle}>
          <ParentLink href={routes.customers.recurrence.index.href({ id: customer.id })}>
            {customer.name}
          </ParentLink>
          <PageTitle>{title}</PageTitle>
        </div>
        <RuleStart customer={customer} latest={findSources(invoices)[0] ?? null} />
      </Layout>
    )
  }
}

export const startRule = createAction(routes.customers.recurrence.new, {
  middleware: [requireMember()],
  async handler(context) {
    let record = await readCustomerRecord(context.get(Repository), context.params.id)
    if (record === null) return customerNotFound()
    if (record.customer.archived) return toRules(record)

    return context.render(<RuleStartPage editor={context.auth.identity} record={record} />)
  },
})

/** The same page with the choice of another invoice over it (`1g`). */
export const pickSource = createAction(routes.customers.recurrence.pick, {
  middleware: [requireMember()],
  async handler(context) {
    let record = await readCustomerRecord(context.get(Repository), context.params.id)
    if (record === null) return customerNotFound()

    let { customer, invoices, plans } = record
    if (customer.archived) return toRules(record)

    let { id } = customer
    let query = (context.url.searchParams.get('q') ?? '').trim()
    return context.render(
      <RuleStartPage
        dialog={
          <SourcePickerDialog
            backHref={
              plans.length === 0
                ? routes.customers.recurrence.index.href({ id })
                : routes.customers.recurrence.new.href({ id })
            }
            customerId={id}
            found={findSources(invoices, query)}
            query={query}
          />
        }
        editor={context.auth.identity}
        record={record}
      />,
    )
  },
})

function toRules({ customer }: CustomerRecord): Response {
  return redirect(routes.customers.recurrence.index.href({ id: customer.id }), 303)
}
