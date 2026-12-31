import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { RemixNode } from 'remix/component'
import { redirect } from 'remix/response/redirect'

import { isRepositoryError } from '../../../data/invoice-repository.ts'
import { today } from '../../../domain/dates.ts'
import type { Invoice } from '../../../domain/invoice.ts'
import { type AskedFrom, askedFrom, askedOnHref } from '../../../ui/asked-from.ts'
import { invoiceActions } from '../../../ui/invoice-actions.ts'
import { renderCustomer } from '../../customers/render-customer.tsx'
import { type PageContext, repositoryOf } from '../../page-context.ts'
import { invoiceNotFound } from '../invoice-not-found.ts'
import { renderInvoiceForm } from '../render-invoice-form.tsx'
import { renderInvoice } from '../render-invoice.tsx'
import { renderInvoices } from '../render-invoices.tsx'
import { renderPreview } from '../render-preview.tsx'
import type { Refusal } from './refusal.ts'

/** A dialog about an invoice, over the page it was asked on. */
export type DrawQuestion = (from: AskedFrom, refusal?: Refusal) => RemixNode

/** What the address and the answer of a question carry. */
export type ActContext = PageContext & { params: { id: string } }
export type AnswerContext = ActContext & { formData: FormData }

/**
 * The question at an act's own address, `href` without the page it was asked on. An act that the
 * invoice's state does not offer has no question, so it leads back to that page.
 */
export async function askAct(
  context: ActContext,
  href: string,
  drawFor: (invoice: Invoice) => DrawQuestion,
): Promise<Response> {
  let invoice = await repositoryOf(context).getInvoice(context.params.id)
  if (invoice === null) return invoiceNotFound()
  return isOffered(invoice, href)
    ? renderQuestion(context, invoice, drawFor(invoice))
    : leadBack(context, invoice)
}

function isOffered(invoice: Invoice, href: string): boolean {
  let { menu, primary } = invoiceActions(invoice, today(), 'detail')
  return [primary, ...menu.flat()].some((action) => action?.href === href)
}

/** Draws the page the question was asked on with the dialog over it. */
export function renderQuestion(
  context: PageContext,
  invoice: Invoice,
  draw: DrawQuestion,
  { refusal, status = 200 }: { refusal?: Refusal; status?: number } = {},
): Promise<Response> {
  let from = askedFrom(context.url)
  let options = { dialog: draw(from, refusal), status }
  switch (from.page) {
    case 'customer':
      return invoice.customerId === null
        ? renderInvoice(context, invoice, options)
        : renderCustomer(context, invoice.customerId, options)
    case 'detail':
      return renderInvoice(context, invoice, options)
    case 'edit':
      return renderInvoiceForm(context, invoice, options)
    case 'list':
      return renderInvoices(context, from.view, options)
    case 'preview':
      return renderPreview(context, invoice, options)
  }
}

/** Back to the page the act was chosen on. */
export function leadBack(context: PageContext, invoice: Invoice): Response {
  return redirect(askedOnHref(invoice, askedFrom(context.url)), 303)
}

/** Draws the dialog again with why a field was refused. */
export function refuseField(
  context: AnswerContext,
  invoice: Invoice,
  draw: DrawQuestion,
  { field, message }: { field: string; message: string },
): Promise<Response> {
  let refusal = { field, message, submitted: context.formData }
  return renderQuestion(context, invoice, draw, { refusal, status: 422 })
}

export type Answering = {
  draw: DrawQuestion
  /** The fields of the dialog that a rule of the store may refuse. */
  fields?: readonly string[]
  /** Where the answer leads, when not back to the page the question was asked on. */
  landing?: () => Response
  perform: () => Promise<unknown>
}

/**
 * Performs an act and leads back to where it was chosen. A refused field comes back in the dialog;
 * any other refusal is about the invoice, which changed since the question was asked, so the page
 * shows it as it stands now and a toast says why nothing happened.
 */
export async function answerQuestion(
  context: AnswerContext,
  invoice: Invoice,
  { draw, fields = [], landing, perform }: Answering,
): Promise<Response> {
  try {
    await perform()
  } catch (error) {
    if (!isRepositoryError(error)) throw error
    let { field, message } = error
    if (field !== null && fields.includes(field)) {
      return refuseField(context, invoice, draw, { field, message })
    }
    flashToast(context, { message, tone: 'error' })
    return leadBack(context, invoice)
  }
  return landing?.() ?? leadBack(context, invoice)
}
