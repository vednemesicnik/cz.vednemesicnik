import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { isRepositoryError, repositoryError } from '../../data/invoice-repository.ts'
import { parseIsoDate, today } from '../../domain/dates.ts'
import { currentVersion } from '../../domain/document-version.ts'
import { renderInvoiceEmail, renderReminderEmail } from '../../domain/invoice-email.ts'
import type { Recipients } from '../../domain/invoice-recipients.ts'
import { deliveryRecipients, keptCopies, recipientLine } from '../../domain/invoice-recipients.ts'
import {
  amountOutstanding,
  awaitsHandover,
  offersPaidHandover,
  parseSendChannel,
} from '../../domain/invoice.ts'
import { authorOf } from '../../domain/person.ts'
import { Documents } from '../../middleware/documents.server.ts'
import { Mail } from '../../middleware/mail.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { deliverInvoice } from './invoice-delivery.ts'
import { invoiceNotFound } from './invoice-not-found.ts'
import { toDetail } from './invoice-redirects.ts'
import { flashSendDraft, sendDraftFrom, takeSendDraft } from './send-draft.server.ts'
import { SendPage } from './send-page.tsx'

export const showSendForm = createAction(routes.invoices.compose, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let [settings, customer] = await Promise.all([
      repository.getSettings(),
      invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
    ])

    let isReminder = context.url.searchParams.get('kind') === 'reminder'
    /* `8b`: the link on `7c`'s band names the act, so the screen it opens is already in the
       branch that performs it. Anything else opens where the screen has always opened. */
    let branch: 'record' | 'send' =
      context.url.searchParams.get('action') === 'record' ? 'record' : 'send'
    let message = isReminder
      ? renderReminderEmail(invoice, settings)
      : renderInvoiceEmail(invoice, settings)
    let copies = deliveryRecipients(invoice, customer, settings).copies
    let draft = takeSendDraft(context, invoice.id, isReminder)

    if (draft !== null) {
      let kept = new Set(draft.copies)
      message = {
        ...message,
        body: draft.body,
        subject: draft.subject,
        to: draft.to === '' ? message.to : draft.to,
      }
      copies = keptCopies(
        copies,
        copies.map((copy) => copy.address).filter((address) => !kept.has(address)),
      )
    }

    return context.render(
      <SendPage
        addressedTo={draft?.addressedTo}
        branch={branch}
        cardEmail={customer?.email ?? null}
        copies={copies}
        editor={context.auth.identity}
        invoice={invoice}
        isReminder={isReminder}
        message={message}
        today={today()}
      />,
    )
  },
})

export const sendInvoice = createAction(routes.invoices.send, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let by = authorOf(context.auth.identity)
    let isReminder = context.formData.get('kind') === 'reminder'

    /*
     * The branch switcher, which performs neither act — `8b`, 22 Sep 2026. It is a
     * submit rather than a radio because each branch owns the page's heading, and `Layout`
     * draws that above anything the page could toggle in CSS. Post, flash, redirect, read
     * back: the same three steps *Vystavit dokument znovu* already takes, which keeps the
     * written message out of the URL — where `8b` wants it kept — and out of a POST answer a
     * reload would repeat.
     */
    let branch = String(context.formData.get('branch') ?? '')
    if (branch === 'record' || branch === 'send') {
      flashSendDraft(context, {
        ...sendDraftFrom(context.formData),
        invoiceId: invoice.id,
        isReminder,
      })

      return redirect(
        `${routes.invoices.compose.href({ id: invoice.id })}?kind=${isReminder ? 'reminder' : 'invoice'}&action=${branch}`,
        303,
      )
    }

    let byEmail = context.formData.get('intent') !== 'record'
    // What the customer ends up holding: the version that was attached, or — on the
    // recorded path — whatever the document currently is.
    let versionNumber = currentVersion(invoice.versions)?.versionNumber ?? null
    let recipients: Recipients = { copies: [], to: invoice.deliveryEmail }

    if (byEmail) {
      let [settings, customer] = await Promise.all([
        repository.getSettings(),
        invoice.customerId === null ? null : repository.getCustomer(invoice.customerId),
      ])

      /*
       * The addresses come from the record, the words from the form. The design has
       * the text editable per invoice before it goes, and nothing else about the
       * message is the sender's to change — retyping a recipient is how an invoice
       * ends up at the wrong company.
       */
      let addressed = isReminder
        ? renderReminderEmail(invoice, settings)
        : renderInvoiceEmail(invoice, settings)

      /*
       * `8b`: one field, every address that will receive it. The form posts the copies
       * that survived — one box per address — so what was removed is what it did not
       * post. Inverting it here keeps `keptCopies` a function that can only take away,
       * and the removal applies to this send and propagates nowhere: the card and
       * Settings are where a copy is turned off for good.
       */
      /*
       * `8b` has *Komu* editable, so an address put right here is written onto the
       * invoice before anything leaves. Without that the message would go one way and
       * the record would say another, and the next send would offer the old address.
       *
       * What decides whether it also reaches the customer's card is **an edit made in
       * this window** — not merely an address that differs from the card. `5a` lets a
       * one-off address be typed onto a single invoice on purpose, and it arrives here
       * as the field's starting value; treating "differs from the card" as the
       * condition would offer to write that deliberate exception back onto the card,
       * ticked in advance, without anybody touching the field. The value the form
       * opened with travels along so the two cases stay apart.
       */
      let openedWith = String(context.formData.get('addressedTo') ?? '')
      let addressee = String(context.formData.get('to') ?? '').trim()
      let editedHere = addressee !== '' && addressee !== openedWith

      if (editedHere && addressee !== invoice.deliveryEmail) {
        invoice = await repository.changeDeliveryAddress(invoice.id, addressee, by)
      }

      if (
        editedHere &&
        context.formData.get('saveToCustomer') === 'yes' &&
        customer !== null &&
        customer.email !== addressee
      ) {
        await repository.updateCustomer(customer.id, { ...customer, email: addressee }, by)
      }

      let offered = deliveryRecipients(invoice, customer, settings)
      let kept = new Set(context.formData.getAll('copy').map((value) => String(value)))
      recipients = {
        copies: keptCopies(
          offered.copies,
          offered.copies.map((copy) => copy.address).filter((address) => !kept.has(address)),
        ),
        to: offered.to,
      }

      let composed = {
        body: String(context.formData.get('body') ?? addressed.body),
        subject: String(context.formData.get('subject') ?? addressed.subject),
        // Not editable on the form, so it comes off the composer rather than the post.
        title: addressed.title,
        to: recipients.to,
      }

      try {
        versionNumber = await deliverInvoice({
          composed,
          copies: recipients.copies,
          invoice,
          isReminder,
          mail: context.get(Mail),
          pdf: context.get(Documents),
          settings,
        })
      } catch (error) {
        if (!isRepositoryError(error)) throw error

        /*
         * `9g`: a send that failed blocks, so it belongs on this screen as a banner
         * rather than a toast — and the screen comes back carrying what was typed. The
         * generic page in `catchProblems` would be readable but would throw away a
         * written e-mail, which is the one thing here nobody wants to do twice.
         */
        return context.render(
          <SendPage
            branch={byEmail ? 'send' : 'record'}
            cardEmail={customer?.email ?? null}
            copies={recipients.copies}
            editor={context.auth.identity}
            invoice={invoice}
            isReminder={isReminder}
            message={composed}
            problem={error.message}
            repair={error.repair}
            today={today()}
          />,
          { status: 422 },
        )
      }
    }

    /*
     * `5d`'s *Předáno*, pressed on the *Vytištěno* band. A press whose answer was lost and that
     * comes again finds the paper already handed over and is answered with the doklad as it
     * stands — a second send line, or a second payment, would record one handover twice.
     */
    let isHandover = context.formData.get('handover') === 'yes'
    if (isHandover && !awaitsHandover(invoice)) return toDetail(invoice)

    // Sending is instantaneous and the app watched it happen, so it stamps the moment
    // rather than asking. The other path is about something that already happened
    // elsewhere, possibly days ago, and there the date is the person's to give.
    let via = byEmail
      ? 'email'
      : (parseSendChannel(String(context.formData.get('via') ?? '')) ?? 'post')
    let submitted = String(context.formData.get('sentOn') ?? '')
    /* The band has no date to give: *Předáno* is said at the moment it happens, so the day is the
       server's rather than whatever day the page was drawn on. */
    let sentOn =
      byEmail || isHandover ? today() : submitted === '' ? today() : parseIsoDate(submitted)
    if (sentOn === null) {
      throw repositoryError('Vyplňte datum odeslání ve tvaru dd.mm.rrrr.')
    }

    /*
     * The address is the app's answer to "where did it go", so a record made by hand carries
     * none — on any channel. `8b`: *„Aplikace zprávu neposlala a neví, z čeho ani kam odešla…
     * co se neví, se neříká."* Left in, an *E-mailem odjinud* record would read exactly like a
     * send the app performed.
     */
    let to = byEmail ? recipientLine(recipients) : ''

    /*
     * *Předáno osobně* on the band is not a record made afterwards, whatever route it posts:
     * `5d` says it at the moment it happens and the day is the server's, so the app did watch
     * it. Only `8b`'s record branch is somebody telling the history about a past act, and only
     * that one earns *zaznamenáno ručně* (`8b`, opraveno 22. 9. 2026).
     */
    let isByHand = !byEmail && !isHandover

    if (isReminder) {
      // `8c`: the reminder branch has asked for the channel and the day since it was drawn, and
      // until now threw both away. The counter moves either way — a reminder that went out in
      // an envelope is one that happened.
      await repository.recordReminder(invoice.id, { isByHand, on: sentOn, to, via }, by)
      return toDetail(invoice)
    }

    await repository.recordSent(
      invoice.id,
      // `8b`: the history names the copies too — months later it is the only record of
      // who was in a position to act on the invoice.
      { isByHand, on: sentOn, to, versionNumber, via },
      by,
    )

    /* *Předáno a zaplaceno* (`5d`, *Při předání zaplaceno*): where the money changes hands at
       the handover — cash or card — the band records both at once, the whole outstanding
       amount on the handover day by the method the invoice names. */
    if (isHandover && context.formData.get('paid') === 'yes' && offersPaidHandover(invoice)) {
      await repository.recordPayment(
        invoice.id,
        { actKey: null, amount: amountOutstanding(invoice), method: invoice.payment, on: sentOn },
        by,
      )
    }

    return toDetail(invoice)
  },
})
