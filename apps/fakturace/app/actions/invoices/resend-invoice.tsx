import { createAction } from 'remix/router'

import { today } from '../../domain/dates.ts'
import { renderInvoiceEmail } from '../../domain/invoice-email.ts'
import { deliveryRecipients, recipientLine } from '../../domain/invoice-recipients.ts'
import { authorOf } from '../../domain/person.ts'
import { Documents } from '../../middleware/documents.server.ts'
import { Mail } from '../../middleware/mail.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { deliverInvoice } from './invoice-delivery.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { toDetail } from './invoice-redirects.ts'
import { ResendPage } from './resend-page.tsx'

/**
 * Sends the invoice, or records that it reached the customer some other way.
 *
 * `7c` puts both on the screen and they are genuinely different acts. **Odeslat
 * e-mailem** is this app doing the sending, so the history is written only once the
 * mail service accepted the message — a failed send records nothing, which is what
 * keeps "Odesláno" from ever being a guess. **Označit jako odeslanou mimo aplikaci**
 * is the person telling the history what they did with an envelope, and the date is
 * theirs to give because it already happened.
 *
 * A reminder posts here too and counts against the invoice without changing its
 * state. `5d` covers the customer with no address at all: there the send is not
 * offered and only the record is.
 */
/** `8b`: the screen that repairs a bounced address. */
export const showResendForm = createAction(routes.invoices.resend, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let customer =
      invoice.customerId === null ? null : await repository.getCustomer(invoice.customerId)

    return context.render(
      <ResendPage
        cardEmail={customer?.email ?? null}
        editor={context.auth.identity}
        invoice={invoice}
      />,
    )
  },
})

/**
 * Repairs the address, optionally on the customer's card too, and sends again.
 *
 * The order matters. The address is written **before** the send, so the message goes
 * where the person asked and the history's `sent` entry names the address that was
 * actually used. A failed send then leaves the repaired address behind, which is
 * right: it was still an improvement on the one that bounced.
 */
export const resendInvoice = createAction(routes.invoices.resendSubmit, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let by = authorOf(context.auth.identity)
    let openedWith = String(context.formData.get('addressedTo') ?? '')
    let entered = String(context.formData.get('to') ?? '').trim()
    let editedHere = entered !== '' && entered !== openedWith

    let addressed = editedHere
      ? await repository.changeDeliveryAddress(invoice.id, entered, by)
      : invoice

    /*
     * Ticked by default, because a wrong address is almost always permanently wrong —
     * but a choice, because a one-off forward should not rewrite the record. And only
     * when something was actually edited here: pressing *Odeslat znovu* without
     * touching the field used to be able to write the same broken address onto the
     * card, which is the one outcome nobody could have wanted.
     */
    if (
      editedHere &&
      context.formData.get('saveToCustomer') === 'yes' &&
      addressed.customerId !== null
    ) {
      let customer = await repository.getCustomer(addressed.customerId)
      if (customer !== null && customer.email !== addressed.deliveryEmail) {
        await repository.updateCustomer(
          customer.id,
          { ...customer, email: addressed.deliveryEmail },
          by,
        )
      }
    }

    let [settings, customer] = await Promise.all([
      repository.getSettings(),
      addressed.customerId === null ? null : repository.getCustomer(addressed.customerId),
    ])

    let composed = renderInvoiceEmail(addressed, settings)
    let recipients = deliveryRecipients(addressed, customer, settings)

    let versionNumber = await deliverInvoice({
      composed,
      copies: recipients.copies,
      invoice: addressed,
      isReminder: false,
      mail: context.get(Mail),
      pdf: context.get(Documents),
      settings,
    })

    await repository.recordSent(
      addressed.id,
      {
        isByHand: false,
        on: today(),
        to: recipientLine(recipients),
        versionNumber,
        via: 'email',
      },
      by,
    )

    return toDetail(addressed)
  },
})
