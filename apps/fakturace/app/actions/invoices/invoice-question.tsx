import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { RemixNode } from 'remix/component'

import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { isRepositoryError } from '../../data/invoice-repository.ts'
import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import type { Refusal } from '../../ui/invoice-questions.tsx'
import { questionAddresses, questionFor } from '../../ui/invoice-questions.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import type { Question } from '../../ui/public/question.ts'
import { QuestionPage } from '../../ui/question-page/component.tsx'
import { questionReturn } from '../../ui/question-return.ts'
import { invoiceNotFound } from './invoice-not-found.ts'

/**
 * What the six `GET`s on an act's address need, and nothing else.
 *
 * Structural rather than the controller's own context type, the way `loadRecurrence` and
 * `refuse` take theirs: it says which four entries these handlers touch, and it types the
 * helper without importing the whole middleware stack.
 */
export type QuestionContext = {
  auth: { identity: LayoutEditor }
  get: (key: typeof Repository) => InvoiceRepository
  params: { id: string }
  render: (node: RemixNode, init?: ResponseInit) => Response
  url: URL
}

/**
 * The act's question on its own address (`10a`): the same path draws it on `GET` and takes the
 * answer on `POST`.
 *
 * **The trail names the act by its confirm label**, which is the word the button carries:
 * *Faktury vydané / 20260014 / Stornovat*. `crumb` is passed rather than read off the question,
 * because a refusal about the document's state arrives with no confirm to name.
 *
 * **The key is minted here**, for every question rather than for the three acts that read it
 * back: this is the one place a drawing happens, and an act that comes to need one later is
 * already carrying it.
 *
 * @param from The screen the act was chosen on, where the answer and the refusal both lead back.
 *   The invoice's own page when there is none.
 */
export async function drawQuestion(
  context: QuestionContext,
  invoice: Invoice,
  question: Question,
  { crumb, from }: { crumb: string; from: unknown },
  init?: ResponseInit,
): Promise<Response> {
  let detail = routes.invoices.detail.href({ id: invoice.id })
  let askedOn = questionReturn(from, context.url)

  return context.render(
    <QuestionPage
      breadcrumbs={[
        { href: routes.invoices.index.href(), label: 'Faktury vydané' },
        { href: detail, label: invoice.number ?? 'Koncept' },
        { label: crumb },
      ]}
      closeHref={askedOn ?? detail}
      editor={context.auth.identity}
      from={askedOn ?? undefined}
      question={{ ...question, actKey: newKey() }}
      section="invoices"
    />,
    init,
  )
}

/**
 * The question as it is asked the first time.
 *
 * Whether the act is *available* is not asked here. The `POST` is what refuses, so a question
 * about an invoice that cannot be cancelled reads the same as one opened over the doklad.
 */
export async function askAboutInvoice(context: QuestionContext, action: string): Promise<Response> {
  let invoice = await context.get(Repository).getInvoice(context.params.id)
  if (invoice === null) return invoiceNotFound()

  /* Unreachable while each route names one of the six, and kept because `questionFor` answers
     for any string: an act added to the route map and not to the six would otherwise render a
     page with no question on it. */
  let question = questionFor(action, invoice, today())
  if (question === null) return invoiceNotFound('Tato akce u faktury neexistuje.')

  let from = context.url.searchParams.get('from')
  return drawQuestion(context, invoice, question, { crumb: crumbOf(question), from })
}

/** The last crumb of a question's page: the act its address names. */
export function crumbOf(question: Question): string {
  return question.crumb ?? question.confirmLabel ?? question.title
}

/**
 * What the reader is given back when the act was refused.
 *
 * The question comes back with what was typed still in it, since a page of apology would take the
 * date, the amount and the note with it, and the sentence lands in one of two places.
 *
 * **One question decides the shape, and it is `9g`'s:** *„spravilo by to pole, které karta
 * má?"* A refusal that names one leaves the pair of buttons and stands under that control,
 * because trying again is the point. Anything else is the state of the doklad: the banner over
 * the question, and the confirm goes — the question is dead, and a confirm that can never
 * succeed is the unreachable primary action refused on 20 Aug.
 *
 * The test is about the **question** and not about where the rule is written, so a refusal naming a
 * control this act does not draw takes the second shape however the server phrased it.
 */
export async function refuseAct(
  context: QuestionContext & { formData: FormData },
  invoice: Invoice,
  action: string,
  field: string | null,
  message: string,
  asking: Asking = askingAbout(action, invoice),
): Promise<Response> {
  let refusal = { field, message, submitted: context.formData }
  let asked = asking(refusal)
  if (asked === null) return invoiceNotFound('Tato akce u faktury neexistuje.')

  /* Read before the confirm can be taken away, because that is the word the crumb carries. */
  let crumb = crumbOf(asked)

  let question: Question = questionAddresses(action, field)
    ? asked
    : { ...asked, closeLabel: 'Zavřít', confirmLabel: undefined, post: undefined, problem: message }

  let from = context.formData.get('from')
  return drawQuestion(context, invoice, question, { crumb, from }, { status: 422 })
}

/**
 * Performs an act, and draws the question again where a rule refused it.
 *
 * Only `RepositoryError` is caught, which is every rule this app enforces and nothing else: it
 * carries a Czech sentence written for whoever is at the screen, and the name of the control
 * that sentence is about when it is about one. Anything else is a fault rather than an answer
 * and goes on to `catchProblems`.
 */
export async function actOn(
  context: QuestionContext & { formData: FormData },
  invoice: Invoice,
  action: string,
  perform: (invoice: Invoice) => Promise<Response>,
  asking?: Asking,
): Promise<Response> {
  try {
    return await perform(invoice)
  } catch (error) {
    if (!isRepositoryError(error)) throw error

    return refuseAct(context, invoice, action, error.field, error.message, asking)
  }
}

/**
 * How a refused act's question is asked again, with the refusal in it.
 *
 * A function rather than the act's name because one act is not the invoice's: the question that edits
 * a payment needs the payment as well, and `questionFor` answers by name alone.
 */
export type Asking = (refusal: Refusal) => Question | null

function askingAbout(action: string, invoice: Invoice): Asking {
  return (refusal) => questionFor(action, invoice, today(), refusal)
}
