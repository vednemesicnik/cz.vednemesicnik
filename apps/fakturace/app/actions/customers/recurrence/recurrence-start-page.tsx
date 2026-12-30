import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { Customer } from '../../../domain/customer.ts'
import { formatDate } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../../domain/public/money.ts'
import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import { routes } from '../../../routes.ts'
import { OldLook } from '../../../ui/old-look/component.tsx'
import { questionTitleStyle } from '../../../ui/public/question.ts'
import type { LayoutEditor } from '../../../ui/layout-editor.ts'
import { ghostButton, primaryButton, secondaryButton } from '../../../ui/public/button.ts'
import { focusRingInset } from '../../../ui/public/focus.ts'
import { inputStyle } from '../../../ui/public/input-style.ts'
import { invoices as invoiceCount } from '../../../ui/public/plurals.ts'
import { summariseRecurrence } from '../../../ui/recurrence-labels.ts'
import { quietBandStyle } from './quiet-band-style.ts'
import { CustomerBanners } from '../customer-banners.tsx'
import { CustomerLayout } from '../customer-layout.tsx'

/**
 * Starting a rule: the question, and the picker that answers it — `1f` and `1g`.
 *
 * *"Prázdný stav se ptá, nehádá."* It offers neither twelve invoices with radio buttons
 * nor a blank form: the one document somebody almost always means — the latest — with
 * everything else behind *Vybrat jinou fakturu*, and a way out for the rule whose first
 * invoice has not been written yet.
 *
 * ## Why the picker is a dialog, and why its rows are links
 *
 * A dialog because choosing an invoice is a detour and not somewhere you come back to;
 * it lives in the URL for the reasons `ui/dialog.tsx` sets out at length. Its rows are
 * links rather than the design's radio-plus-confirm, because a radio does not submit
 * anything on its own and a picker that needed script to pick would be a picker that did
 * not work. One press instead of two, and the same destination.
 */

const introStyle = css({ maxWidth: '660px' })

const leadStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const latestStyle = css({
  alignItems: 'center',
  background: 'var(--color-accent-100)',
  borderRadius: 'var(--radius-md)',
  display: 'grid',
  gap: '12px',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  padding: '13px 15px',

  '@media (max-width: 620px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
  },
})

const kickerStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-3xs)',
  lineHeight: 'var(--line-height-3xs)',
})

const orStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  marginTop: '16px',
})

const mutedStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const backdropStyle = css({
  alignItems: 'flex-start',
  background: 'var(--color-overlay)',
  display: 'flex',
  inset: 0,
  justifyContent: 'center',
  padding: '10vh 20px 20px',
  position: 'fixed',
  zIndex: 40,
})

const cardStyle = css({
  background: 'var(--color-surface)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  maxWidth: '560px',
  padding: '22px 24px 20px',
  width: '100%',
})

const listStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  maxHeight: '224px',
  overflow: 'auto',
})

const rowStyle = css({
  alignItems: 'center',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--color-text)',
  display: 'grid',
  fontSize: 'var(--font-size-xs)',
  gap: '10px',
  gridTemplateColumns: '92px minmax(0, 1fr) 86px 78px',
  lineHeight: 'var(--line-height-xs)',
  padding: '8px 9px',
  textDecoration: 'none',

  /* Accent, not the grey a record gets: in this list the row *is* the choice, so the tint is
     a run-up to the colour picking it would fill. */
  '&:hover': {
    background: 'var(--color-accent-100)',
  },

  /* Inset, because `listStyle` above is `overflow: auto` — an outside ring on the first and
     last row is sliced off by the scroll box. */
  ...focusRingInset,
})

const searchStyle = css({ display: 'flex', gap: '8px' })

const dialogFootStyle = css({
  alignItems: 'center',
  borderTop: '1px solid var(--color-divider)',
  display: 'flex',
  gap: '8px',
  marginTop: '4px',
  paddingTop: '14px',
})

export type RecurrenceStartPageProps = {
  /** Every invoice a rule may stand on, newest first. Empty when there is nothing to copy. */
  candidates: Invoice[]
  customer: Customer
  editor: LayoutEditor
  /** Open the picker over the question. */
  picking: boolean
  plans: RecurrencePlan[]
  /** What was typed into the picker's search box. */
  query: string
  today: Temporal.PlainDate
}

export function RecurrenceStartPage(handle: Handle<RecurrenceStartPageProps>) {
  return () => {
    let { candidates, customer, editor, picking, plans, query, today } = handle.props

    let closeHref = routes.customers.recurrence.new.href({ id: customer.id })
    let latest = candidates[0] ?? null

    return (
      <CustomerLayout
        current="recurrence"
        customer={customer}
        dialog={
          picking ? (
            <OldLook>
              <InvoicePicker
                candidates={candidates}
                closeHref={closeHref}
                customerId={customer.id}
                query={query}
              />
            </OldLook>
          ) : undefined
        }
        editor={editor}
        recurrenceCount={plans.length}
        title={`Nové opakování — ${customer.name}`}
      >
        <CustomerBanners customer={customer} plans={plans} today={today} />
        <OldLook>
          {/*
          Only once there is something to summarise. On a customer with no rule the page
          below already asks the question in full, and "zatím bez pravidla" would be the
          same offer made twice, two centimetres higher and in smaller type.
        */}
          {plans.length === 0 ? null : (
            <div mix={quietBandStyle}>
              <span>{summariseRecurrence(plans, today)}</span>
            </div>
          )}

          <div mix={introStyle}>
            <h2>Opakovat některou z minulých faktur?</h2>
            <p mix={leadStyle}>
              Pravidlo vystaví stejné položky samo v daný den. Z vybrané faktury se převezmou
              položky a ceny — jednorázově; dál se mění v pravidle a vystavuje se podle nich, ne
              podle poslední faktury. Splatnost a adresu doručení pravidlo nenese: berou se z údajů
              odběratele při každém vystavení, takže změna u odběratele platí i pro faktury, které
              pravidlo teprve vystaví.
            </p>

            {latest === null ? (
              <p mix={mutedStyle}>
                Tenhle odběratel zatím nemá vystavenou fakturu, ze které by se dalo vyjít. Položky
                pravidla napíšete rovnou.
              </p>
            ) : (
              <div mix={latestStyle}>
                <div>
                  <div mix={kickerStyle}>Poslední faktura</div>
                  <div
                    style={{
                      fontSize: 'var(--font-size-sm)',
                      lineHeight: 'var(--line-height-sm)',
                      marginTop: '3px',
                    }}
                  >
                    <Summary invoice={latest} />
                  </div>
                </div>
                <a
                  href={routes.customers.recurrence.fromInvoice.href({
                    id: customer.id,
                    invoiceId: latest.id,
                  })}
                  mix={primaryButton}
                >
                  Opakovat tuto
                </a>
              </div>
            )}

            <div mix={orStyle}>
              {candidates.length > 1 ? (
                <>
                  <span mix={mutedStyle}>Nebo</span>
                  <a
                    href={routes.customers.recurrence.pick.href({ id: customer.id })}
                    mix={secondaryButton}
                  >
                    Vybrat jinou fakturu
                  </a>
                </>
              ) : null}
              <a
                href={routes.customers.recurrence.blank.href({ id: customer.id })}
                mix={latest === null ? primaryButton : ghostButton}
              >
                Napsat položky ručně
              </a>
            </div>

            <p mix={mutedStyle} style={{ marginTop: '22px' }}>
              Vybraná faktura se nezmění ani nepřestane platit — pravidlo si z ní obsah jen
              zkopíruje. Nic se nevystaví, dokud pravidlo neuložíte.
            </p>
          </div>
        </OldLook>
      </CustomerLayout>
    )
  }
}

/**
 * The invoice the rule will copy — a search over what this customer has already been sent.
 *
 * Its own backdrop rather than `Dialog`, because what is inside is a search form and a list
 * of results, not the two-button decision that component draws. It is handed to
 * `CustomerLayout` as a dialog so the page behind it goes `inert` like any other.
 */
function InvoicePicker(
  handle: Handle<{
    candidates: Invoice[]
    closeHref: string
    customerId: string
    query: string
  }>,
) {
  return () => {
    let { candidates, closeHref, customerId, query } = handle.props

    return (
      <div mix={backdropStyle}>
        <div aria-modal="true" mix={cardStyle} role="dialog">
          <div>
            <h2 mix={questionTitleStyle} style={{ margin: 0 }}>
              Vybrat fakturu
            </h2>
            <p mix={mutedStyle} style={{ margin: '4px 0 0' }}>
              Z faktury se převezmou položky a ceny. Splatnost a adresu doručení nese odběratel —
              berou se z jeho údajů při každém vystavení.
            </p>
          </div>

          {/*
            A GET form, so searching is a place the back button understands and a
            half-finished search can be reloaded. Method and action spelled out because
            the default would post it.
          */}
          <form
            action={routes.customers.recurrence.pick.href({ id: customerId })}
            method="get"
            mix={searchStyle}
          >
            <input
              aria-label="Hledat fakturu"
              mix={inputStyle}
              name="q"
              placeholder="Číslo, položka nebo částka"
              style={{ flex: 1 }}
              type="search"
              value={query}
            />
            <button mix={secondaryButton} type="submit">
              Hledat
            </button>
          </form>

          <div mix={kickerStyle}>
            {query === '' ? 'Nejnovější' : 'Nalezené'} · {invoiceCount(candidates.length)}
          </div>

          <div mix={listStyle}>
            {candidates.length === 0 ? (
              <p mix={mutedStyle}>Nic takového tu není.</p>
            ) : (
              candidates.map((invoice) => (
                <a
                  href={routes.customers.recurrence.fromInvoice.href({
                    id: customerId,
                    invoiceId: invoice.id,
                  })}
                  key={invoice.id}
                  mix={rowStyle}
                >
                  <span class="num">{invoice.number ?? '—'}</span>
                  <span>{invoice.items[0]?.description ?? '—'}</span>
                  <span class="num" style={{ textAlign: 'end' }}>
                    {formatAmountWithCurrency(invoice.total)}
                  </span>
                  <span class="num" mix={mutedStyle} style={{ textAlign: 'end' }}>
                    {formatDate(invoice.issueDate)}
                  </span>
                </a>
              ))
            )}
          </div>

          <div mix={dialogFootStyle}>
            <a href={closeHref} mix={ghostButton}>
              Zrušit
            </a>
            <span mix={mutedStyle} style={{ marginLeft: 'auto' }}>
              Storna a koncepty se nenabízejí.
            </span>
          </div>
        </div>
      </div>
    )
  }
}

/** "20260014 · Zkušební grant · 32 000 Kč · 5. 7. 2026" — the design's one line. */
function Summary(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let { invoice } = handle.props

    return (
      <>
        <span class="num" style={{ fontWeight: 600 }}>
          {invoice.number ?? '—'}
        </span>
        {` · ${invoice.items[0]?.description ?? '—'} · `}
        <span class="num">{formatAmountWithCurrency(invoice.total)}</span>
        {' · '}
        <span class="num">{formatDate(invoice.issueDate)}</span>
      </>
    )
  }
}
