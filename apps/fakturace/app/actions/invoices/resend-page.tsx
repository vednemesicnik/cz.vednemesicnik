import { formatDateTime } from '@vednemesicnik/server-kit/prague-time.ts'
import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { Invoice } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { primaryButton, secondaryButton } from '../../ui/public/button.ts'
import { inputStyle } from '../../ui/public/input-style.ts'
import { SaveToCustomer } from '../../ui/save-to-customer.tsx'

/**
 * Repairing a bounced address and sending the same invoice again.
 *
 * `8b`. Two ways in — *Opravit* on the row and *Opravit adresu* in the band on the
 * detail — and both mean the same thing: the customer never got it, the address was
 * wrong, put it right.
 *
 * ## Why this is not the send screen with one field swapped
 *
 * There is nothing to compose. The message went out once already and the only thing
 * wrong with it was where it was addressed, so re-opening the subject and the body would
 * invite an edit nobody came here to make. What this screen asks is one address and one
 * decision about the customer's card.
 *
 * ## What it must say out loud
 *
 * That the document does not change. `8b` spends a whole panel on it, and the reason is
 * that the person is about to press a button on an invoice somebody already holds: same
 * number, same frozen customer, same PDF. Only the channel moves — the e-mail address is
 * not printed and is not part of the copy the customer was given, which is exactly why
 * this is allowed on a document that is otherwise locked.
 */

const columnsStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '24px 30px',
  gridTemplateColumns: 'minmax(0, 1fr) 280px',

  '@media (max-width: 900px)': {
    gridTemplateColumns: 'minmax(0, 1fr)',
  },
})

const stackStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

const fieldStyle = css({ display: 'flex', flexDirection: 'column', gap: '5px' })

const labelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const hintStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

const asideStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: 0,
})

/* Red, with the tag it belongs to — 3b's "něco se pokazilo nebo uteklo". */
const alarmStyle = css({
  background: 'var(--color-danger-fill)',
  border: '1px solid var(--color-danger-line)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-danger-ink)',
  padding: '13px 15px',
})

const alarmTitleStyle = css({
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-xs)',
  marginBottom: '4px',
})

const alarmBodyStyle = css({ fontSize: 'var(--font-size-xs)', lineHeight: 'var(--line-height-xs)' })

const noticeStyle = css({
  background: 'var(--color-surface)',
  borderRadius: 'var(--radius-md)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  padding: '13px 15px',
})

const noticeTitleStyle = css({ fontWeight: 500, marginBottom: '3px' })

const mutedStyle = css({ color: 'var(--color-ink-soft)' })

const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  marginTop: '4px',
})

const cardStyle = css({
  background: 'var(--color-surface)',
  border: '1px solid var(--color-line-control)',
  borderRadius: 'var(--radius-lg)',
  padding: '18px 20px',
})

const cardTitleStyle = css({
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-xs)',
  margin: '0 0 10px',
})

export type ResendPageProps = {
  /** The address on the customer's card — the one the offer would replace. */
  cardEmail: string | null
  editor?: LayoutEditor
  invoice: Invoice
  orgName: string
}

export function ResendPage(handle: Handle<ResendPageProps>) {
  return () => {
    let { cardEmail, editor, invoice, orgName } = handle.props

    let title = `Odeslat znovu — faktura ${invoice.number ?? ''}`
    let undelivered = invoice.undelivered

    return (
      <Layout
        breadcrumbs={[
          { href: routes.invoices.index.href(), label: 'Faktury vydané' },
          {
            href: routes.invoices.detail.href({ id: invoice.id }),
            label: invoice.number ?? 'Koncept',
          },
          { label: 'Odeslat znovu' },
        ]}
        editor={editor}
        heading={title}
        orgName={orgName}
        section="invoices"
        subtitle={`Pro ${invoice.customer.name}`}
        title={title}
      >
        <div mix={columnsStyle}>
          <form
            action={routes.invoices.resendSubmit.href({ id: invoice.id })}
            method="post"
            mix={stackStyle}
          >
            <CsrfField />
            <input name="addressedTo" type="hidden" value={invoice.deliveryEmail} />

            {undelivered === null ? null : (
              <div mix={alarmStyle} role="alert">
                <div mix={alarmTitleStyle}>Faktura {invoice.number ?? ''} se nedoručila</div>
                <div mix={alarmBodyStyle}>
                  Adresa <span class="num">{invoice.deliveryEmail}</span> — {undelivered.reason}.
                  Faktura je vystavená a dlužná: odeslání proběhlo, selhalo až doručení, takže na
                  řádku i v detailu svítí Nedoručeno.
                </div>
              </div>
            )}

            <div mix={fieldStyle}>
              <label mix={labelStyle} for="resend-to">
                Komu
              </label>
              <input
                id="resend-to"
                mix={inputStyle}
                name="to"
                required
                type="email"
                value={invoice.deliveryEmail}
              />
              {undelivered === null ? null : (
                <span mix={hintStyle}>
                  Poslední pokus {formatDateTime(undelivered.at)} — {undelivered.reason}.
                </span>
              )}
            </div>

            {cardEmail === null ? null : (
              <SaveToCustomer
                cardEmail={cardEmail}
                field="resend-to"
                openedWith={invoice.deliveryEmail}
              />
            )}

            <div mix={noticeStyle}>
              <div mix={noticeTitleStyle}>Doklad se nemění</div>
              <span mix={mutedStyle}>
                Faktura {invoice.number ?? ''} zůstane přesně taková, jaká je — stejné číslo, stejné
                údaje odběratele, stejné PDF. Mění se jen adresa, na kterou se posílá.
              </span>
            </div>

            <div mix={actionsStyle}>
              <button mix={primaryButton} type="submit">
                Odeslat znovu
              </button>
              <a href={routes.invoices.detail.href({ id: invoice.id })} mix={secondaryButton}>
                Zrušit
              </a>
            </div>
          </form>

          <div mix={cardStyle}>
            <h2 mix={cardTitleStyle}>Co se stane</h2>
            <p mix={asideStyle}>
              Odejde tentýž dokument, který je u faktury uložený. V historii přibude druhý záznam s
              časem a novou adresou — první nezmizí, aby bylo doložitelné, kam se posílalo dřív.
            </p>
          </div>
        </div>
      </Layout>
    )
  }
}
