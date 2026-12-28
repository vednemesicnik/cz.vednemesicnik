import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import type { Customer } from '../../domain/customer.ts'
import { isReadyToInvoice } from '../../domain/customer.ts'
import { routes } from '../../routes.ts'
import type { Crumb } from '../../ui/breadcrumbs/component.tsx'
import { CsrfField } from '../../ui/csrf-field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { primaryButton, secondaryButton } from '../../ui/public/button.ts'
import { ScreenBanner } from '../../ui/screen-banner/component.tsx'
import { customerTabs, Tabs } from '../../ui/tabs.tsx'

/**
 * The block every view of one customer opens with: the trail, the name, the state tag,
 * the actions, the tabs.
 *
 * Remix 3 has no layout routes and no `<Outlet />` — an action renders a whole page — so
 * this is a component wrapping `Layout`, not a routing feature. Route-local rather than
 * `app/ui/`: only this one route group draws it, and a component sits with its narrowest owner.
 *
 * ## What it does not take
 *
 * No `subtitle`, no `actions`, no `summary`. All three were asked of the design and all
 * three came back refused, for the same reason: the block promises the same height on
 * every tab, and a slot a tab may fill differently is a promise kept by discipline
 * instead of by code.
 *
 * The description line is gone rather than unified. The record has no field that would
 * always fill one — there is no legal form on a `Customer`, and `created` may be null —
 * and for an organisation the legal form is already inside the name in the heading. The
 * height is now constant by construction: there is nothing left to leave out.
 */

const tagStyle = css({
  borderRadius: 'var(--radius-pill)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-2xs)',
  padding: '3px 9px',
  whiteSpace: 'nowrap',
})

const archivedTagStyle = css({
  background: 'var(--color-neutral-100)',
  border: '1px solid var(--color-neutral-300)',
  color: 'var(--color-neutral-700)',
})

const incompleteTagStyle = css({
  background: 'var(--color-warn-fill)',
  border: '1px solid var(--color-warn-line)',
  color: 'var(--color-warn-ink)',
})

export type CustomerTab = 'details' | 'overview' | 'recurrence'

/** Nothing on the overview, where the customer's own name is already the last crumb. */
const LEAF: Record<CustomerTab, string | null> = {
  details: 'Údaje',
  overview: null,
  recurrence: 'Opakování',
}

export type CustomerLayoutProps = {
  children?: RemixNode
  current: CustomerTab
  customer: Customer
  /** Handed straight to `Layout`, which draws it outside the shell it makes `inert`. */
  dialog?: RemixNode
  editor?: LayoutEditor
  orgName: string
  /** The Opakování tab's badge. A count rather than the rules: the block reads no plan. */
  recurrenceCount: number
  title: string
}

export function CustomerLayout(handle: Handle<CustomerLayoutProps>) {
  return () => {
    let { children, current, customer, dialog, editor, orgName, recurrenceCount, title } =
      handle.props

    return (
      <Layout
        actions={<CustomerActions customer={customer} />}
        breadcrumbs={trail(customer, current)}
        dialog={dialog}
        editor={editor}
        hasTabs
        heading={customer.name}
        headingAside={<StateTag customer={customer} />}
        orgName={orgName}
        section="customers"
        title={title}
      >
        {/*
          The middle rung: this screen offers three navigation landmarks and each names the
          reach of its jump — *Sekce aplikace* the app, this one a single record, *Cesta ke
          stránce* the page. Named after the record rather than after being tabs, per
          `04 Navigace a hlášky`: *„Jméno pojmenuje rozsah, ve kterém se skáče."*
        */}
        <Tabs
          label="Části odběratele"
          tabs={customerTabs(customer.id, current, recurrenceCount, {
            details: routes.customers.details.href({ id: customer.id }),
            overview: routes.customers.detail.href({ id: customer.id }),
            recurrence: routes.customers.recurrence.href({ id: customer.id }),
          })}
        />
        {/*
          The banner a browser module raises, drawn here rather than by `Layout`: `9g` keeps the
          heading and the strip one block that does not move, so it stands under the tabs as the
          first content of the tab. Once for all four of them, which is what stops the four pages
          drawing four of it.
        */}
        <ScreenBanner />
        {children}
      </Layout>
    )
  }
}

function trail(customer: Customer, current: CustomerTab): Crumb[] {
  let leaf = LEAF[current]
  let customers = { href: routes.customers.index.href(), label: 'Odběratelé' }

  /*
   * On the overview the customer is the page, so its crumb carries no href. Giving the
   * two shapes one branch is what stops the overview linking to itself.
   */
  if (leaf === null) return [customers, { label: customer.name }]

  return [
    customers,
    { href: routes.customers.detail.href({ id: customer.id }), label: customer.name },
    { label: leaf },
  ]
}

/** At most one, because the archive already implies everything the other one would say. */
function StateTag(handle: Handle<{ customer: Customer }>) {
  return () => {
    let { customer } = handle.props

    if (customer.archived) {
      return <span mix={[tagStyle, archivedTagStyle]}>Archivovaný</span>
    }

    if (!isReadyToInvoice(customer)) {
      return <span mix={[tagStyle, incompleteTagStyle]}>Chybí údaje</span>
    }

    return null
  }
}

/**
 * The head's actions, decided by the customer and never by the tab.
 *
 * An action that cannot succeed is not drawn at all. That is the opposite of the `.btn`
 * spec's default — a disabled button stays visible at 45% so the obstacle is legible —
 * and the design settled the exception explicitly: here the obstacle is already named by
 * the band under the tabs, complete with the link that fixes it, so a grey button would
 * only take a slot in a row that has to stay one line tall.
 *
 * Archiving is deliberately not here. It quietly pauses running rules — money that
 * arrived by itself stops, and the mistake shows up a month later — so it stays behind
 * the edit page's footer, next to the sentence naming that consequence. Coming back out
 * of the archive destroys nothing and unlocks the screen somebody came to use, so it
 * belongs up here with the rest.
 */
function CustomerActions(handle: Handle<{ customer: Customer }>) {
  return () => {
    let { customer } = handle.props

    if (customer.archived) {
      return (
        <form action={routes.customers.archive.href({ id: customer.id })} method="post">
          <CsrfField />
          <input name="archived" type="hidden" value="" />
          <button mix={primaryButton} type="submit">
            Vrátit z archivu
          </button>
        </form>
      )
    }

    return (
      <>
        <a href={routes.customers.edit.href({ id: customer.id })} mix={secondaryButton}>
          Upravit
        </a>
        {isReadyToInvoice(customer) ? (
          <a
            href={`${routes.invoices.new.href()}?customer=${encodeURIComponent(customer.id)}`}
            mix={primaryButton}
          >
            Nová faktura
          </a>
        ) : null}
      </>
    )
  }
}
