import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { RepositoryRepair } from '../../data/invoice-repository.ts'
import { currentVersion } from '../../domain/document-version.ts'
import type { InvoiceMessage } from '../../domain/invoice-email.ts'
import { paymentLines } from '../../domain/invoice-email.ts'
import type { Copy } from '../../domain/invoice-recipients.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import { formatFileSize } from '../../ui/file-size.ts'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { primaryButton, secondaryButton } from '../../ui/public/button.ts'
import { inputStyle } from '../../ui/public/input-style.ts'
import { SaveToCustomer } from '../../ui/save-to-customer.tsx'

/**
 * Sending an invoice or a reminder, and recording one that went another way.
 *
 * ## Two ways out, and they are not the same act
 *
 * `7c` puts both on the document: **Odeslat e-mailem** as the primary action, and
 * *"Označit jako odeslanou mimo aplikaci"* beside it. The first is the app doing the
 * sending — the message goes out with the filed PDF attached and the history is
 * written only once the mail service accepted it, so "Odesláno" is never a guess. The
 * second is a person telling the history what they did with an envelope, which is why
 * that path owns the date: it already happened, possibly days ago.
 *
 * There is no "open in your mail client" any more. It was here while the app could not
 * send at all, and a link that hands the job back to the operator is not a second way
 * of doing this — it is the absence of the first.
 *
 * The body starts from the template in Nastavení with the placeholders filled, and
 * stays editable — the design is explicit that the text is adjustable per invoice
 * before it goes. So is the address: `8b` puts *Komu* at the top of the form, and an
 * address corrected here is written onto the invoice before the message leaves, so the
 * history names where it actually went rather than where it used to be addressed.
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

const stackStyle = css({ display: 'flex', flexDirection: 'column', gap: '14px' })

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

/* Mixed onto `inputStyle`, which carries the size — so the leading is `sm`'s. */
const bodyStyle = css({
  fontFamily: 'var(--font-body)',
  lineHeight: 'var(--line-height-sm)',
  minHeight: '190px',
  resize: 'vertical',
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

const summaryStyle = css({
  display: 'grid',
  fontSize: 'var(--font-size-xs)',
  gap: '7px 14px',
  gridTemplateColumns: 'auto 1fr',
  lineHeight: 'var(--line-height-xs)',
})

const mutedStyle = css({ color: 'var(--color-ink-soft)' })

/*
 * The rule inside `Co odchází`, between who gets it and what it says about the money.
 * `8b` draws the card as two blocks rather than one list: the top is the envelope and the
 * bottom is the payment block the message prints, and reading them as one run makes an
 * address look like a figure.
 */
const summaryRuleStyle = css({
  borderTop: '1px solid var(--color-divider)',
  margin: '13px 0 12px',
})

/* Each copy on its own line, as the card draws them — addresses, not the form's controls. */
const summaryCopiesStyle = css({ display: 'flex', flexDirection: 'column' })

/*
 * The strip under the message: the file as an object, on the tint that sets it apart from
 * the fields above without making it a field itself — it takes no input and has no label.
 */
const attachmentStripStyle = css({
  alignItems: 'center',
  background: 'var(--color-surface)',
  borderRadius: 'var(--radius-md)',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: 'var(--font-size-xs)',
  gap: '9px',
  lineHeight: 'var(--line-height-xs)',
  padding: '11px 13px',
})

/* The card's `Příloha` cell, which holds three things on one line rather than one value. */
const attachmentRowStyle = css({
  alignItems: 'baseline',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px',
})

/* Pushed to the far end of the strip it closes. The card's link is not: see the row. */
const attachmentEndStyle = css({ marginLeft: 'auto' })

/* The link and its hint on one line, under the note the card ends with. */
const openDocumentStyle = css({
  alignItems: 'baseline',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: 'var(--font-size-xs)',
  gap: '8px',
  lineHeight: 'var(--line-height-xs)',
  margin: '7px 0 0',
})

/* The second way out, set apart by a rule rather than by a heading it does not need. */
/*
 * `8b`: *„Linka, která blok dosud oddělovala, odchází; větve dělí přepínač a mezera."* There is
 * nothing to divide any more — only one branch is on the screen at a time.
 */
const recordStyle = css({ display: 'flex', flexDirection: 'column', gap: '14px' })

/**
 * The branch switcher, in the shape of the design's segmented control.
 *
 * Buttons rather than the radios `8b` sketches, and the reason is the heading above them: each
 * branch has its own, `Layout` draws it in its own header, and nothing on the page reaches it
 * with `:has()`. A radio could keep the part-written message or give each branch its heading,
 * never both — so the press goes to the server, which redraws the other branch with the message
 * handed back (`8b`, 22. 9. 2026). Design on the drawn radio: *„Radio není rozhodnutí…
 * Tvar ovladače je to, co se má prohnout."*
 *
 * The shape is `Choice`'s, copied rather than imported: that component is a radio group, and what
 * is wanted here is its look on two submits.
 */
const switcherStyle = css({
  background: 'var(--color-surface)',
  border: '1px solid var(--color-line-control)',
  borderRadius: '10px',
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: '2px',
  marginBottom: '4px',
  padding: '3px',
})

const switcherOptionStyle = css({
  background: 'transparent',
  border: 0,
  borderRadius: '7px',
  color: 'var(--color-neutral-700)',
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-xs)',
  padding: '5px 11px',
  whiteSpace: 'nowrap',

  '&:hover': { background: 'var(--color-hover-quiet)', color: 'var(--color-text)' },

  '&:focus-visible': { outline: '2px solid var(--color-accent)', outlineOffset: '1px' },

  /* The branch you are on. `aria-current` rather than a class, so the mark the eye reads and the
     one a screen reader reads are the same attribute. */
  '&[aria-current]': {
    background: 'var(--color-surface-raised)',
    boxShadow: 'var(--shadow-sm)',
    color: 'var(--color-text)',
    cursor: 'default',
  },
})

const noteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  marginTop: '14px',
})

const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  marginTop: '4px',
})

const channelStyle = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '18px',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const radioStyle = css({ alignItems: 'center', display: 'flex', gap: '7px' })

const copiesStyle = css({ display: 'flex', flexDirection: 'column', marginTop: '3px' })

/*
 * A row, not a pill. A pill in this app means a **state** — `Nedoručeno`, `Zaplacená` —
 * and nobody clicks one; borrowing its shape for a control would put a third thing
 * between the library's badges and its buttons. So: plain text, a native checkbox, and
 * the whole 34 px row as the target.
 */
const copyRowStyle = css({
  alignItems: 'center',
  cursor: 'pointer',
  display: 'flex',
  fontSize: 'var(--font-size-xs)',
  gap: '9px',
  lineHeight: 'var(--line-height-xs)',
  minHeight: '34px',

  // An address offers no break of its own, so a narrow window pushes the row out sideways
  // rather than wrapping it. `anywhere` and not `break-word`, because only `anywhere` also
  // lets the flex item shrink below the width of the address inside it.
  overflowWrap: 'anywhere',

  // Struck through and greyed once it is off, so the list still says who *was* offered
  // — a row that simply lost its emphasis would read as a rendering accident.
  '& input:not(:checked) ~ *': {
    color: 'var(--color-ink-soft)',
    textDecoration: 'line-through',
  },
})

const chipSourceStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

/* Red, and it stays: `9g` — "chyba zůstává, dokud ji nezavřete". */
const problemStyle = css({
  background: 'var(--color-danger-fill)',
  border: '1px solid var(--color-danger-line)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  marginBottom: '18px',
  padding: '12px 15px',
})

const SEND_FORM_ID = 'send-form'

/* The way out, inside the banner that named the problem — `8b` draws it there rather than
   beside Odeslat, which stays lit: the block is held by the send path, not by the button. */
const repairStyle = css({ display: 'flex', marginTop: '10px' })

const warningStyle = css({
  background: 'var(--color-warn-fill)',
  border: '1px solid var(--color-warn-line)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--color-warn-ink)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  marginBottom: '18px',
  padding: '12px 15px',
})

export type SendPageProps = {
  /**
   * Why the last attempt did not go, in the words the rule refused with.
   *
   * `9g` reserves the toast for what finished in the background and left the work
   * going; a send that failed did neither, so it belongs on this screen as a banner —
   * beside the message it did not manage to send, which is still here to try again.
   */
  problem?: string
  /**
   * The way out of `problem`, when the refusal has one.
   *
   * Read off `RepositoryError.repair` rather than off the sentence: matching on wording
   * would work until somebody edits it, and the banner would quietly lose its button.
   */
  repair?: RepositoryRepair | null
  /**
   * The address the window opened with, when it differs from the one in *Komu*.
   *
   * Only a draft carried back from *Vystavit dokument znovu* has one: an address typed before
   * that press is still an edit, and the send that follows has to see it as one or it would
   * neither write it onto the invoice nor offer it to the card.
   */
  addressedTo?: string
  /**
   * The address on the customer's card, or null when the invoice has no customer.
   *
   * Named in the offer to save a corrected address, because this screen — unlike the
   * resend window — carries no evidence that anything was wrong with the old one.
   */
  cardEmail: string | null
  /**
   * Everyone who will receive it besides the addressee, each labelled with where it
   * came from — `8b` wants "kdo tenhle e-mail dostane" answered once, not in halves.
   */
  copies: readonly Copy[]
  editor?: LayoutEditor
  invoice: Invoice
  /**
   * Which of the screen's two branches is open — `8b`'s *Odeslat e‑mailem* or *Odešla mimo
   * aplikaci*. The switcher submits and the server redraws, so this is the whole of the state.
   */
  branch: 'record' | 'send'
  /** A reminder rather than the invoice itself; changes the wording, not the flow. */
  isReminder: boolean
  message: InvoiceMessage
  orgName: string
  today: Temporal.PlainDate
}

export function SendPage(handle: Handle<SendPageProps>) {
  return () => {
    let {
      addressedTo,
      branch,
      cardEmail,
      copies,
      editor,
      invoice,
      isReminder,
      message,
      orgName,
      problem,
      repair = null,
      today,
    } = handle.props

    /*
     * `8b`: *„Nadpis pojmenuje čin, ne směr peněz."* The verb names what happens on this
     * screen — sending — and the exact kind of document names itself, because the state, the
     * menu item and the PDF all already do. Where the money goes is the message's heading's
     * to say (`8a`), not this one's: it would be explaining the refund to whoever caused it.
     */
    let isCorrection = invoice.series === 'correction'
    let isRecording = branch === 'record'
    /*
     * `8b` gives the second branch its own verb — *Zaznamenat odeslání faktury ⟨číslo⟩* — because
     * the two branches do different things and a heading that named only the document would
     * promise the same act twice. Both stay verbs: the sibling screens are *Odeslat fakturu* and
     * *Upomínka k faktuře*, and a noun would be a third pattern for one screen.
     */
    let title = isRecording
      ? isReminder
        ? `Zaznamenat upomínku k ${isCorrection ? 'opravnému dokladu' : 'faktuře'} ${invoice.number ?? ''}`
        : `Zaznamenat odeslání ${isCorrection ? 'opravného dokladu' : 'faktury'} ${invoice.number ?? ''}`
      : isReminder
        ? `Upomínka k ${isCorrection ? 'opravnému dokladu' : 'faktuře'} ${invoice.number ?? ''}`
        : `Odeslat ${isCorrection ? 'opravný doklad' : 'fakturu'} ${invoice.number ?? ''}`

    let hasRecipient = message.to !== ''
    let openedWith = addressedTo ?? message.to
    let documentHref = routes.invoices.document.href({ id: invoice.id })

    /*
     * What is going out, named. `8b` draws the card in two states of the data rather than
     * two periods — with the row and without it — and a document whose filing never
     * recorded a name stays in the second one: the file on Drive has a name nobody wrote
     * down, and `20260812120000_filed_document_name_and_size` says why it is not fetched
     * to find out. The size can be missing on its own without taking the row with it,
     * since the name is what the row is about.
     */
    let filed = currentVersion(invoice.versions)
    let attachment =
      filed === null || filed.fileName === null
        ? null
        : {
            name: filed.fileName,
            size: filed.sizeBytes === null ? null : formatFileSize(filed.sizeBytes),
          }

    return (
      <Layout
        breadcrumbs={[
          { href: routes.invoices.index.href(), label: 'Faktury vydané' },
          {
            href: routes.invoices.detail.href({ id: invoice.id }),
            label: invoice.number ?? 'Koncept',
          },
          { label: isReminder ? 'Upomínka' : 'Odeslání' },
        ]}
        editor={editor}
        heading={title}
        orgName={orgName}
        section="invoices"
        subtitle={
          /* The second branch says what it will and will not do, because *Zaznamenat* beside an
             address would read as an address it is about to write to (`8b`). */
          isRecording
            ? `${isCorrection ? 'Opravný doklad' : 'Faktura'} odešla jinudy — zapíše se jen záznam do historie. Nic neodchází.`
            : hasRecipient
              ? `Pro ${invoice.customer.name} · ${message.to}`
              : `Pro ${invoice.customer.name}`
        }
        title={title}
      >
        {problem === undefined ? null : (
          <div mix={problemStyle} role="alert">
            {problem}
            {/*
              The repair only exists for the refusal that has one (`8b`): a filed PDF that
              stopped matching what was issued. Everything else this banner carries is a
              sentence and something to go and do by hand, and a button under those would
              promise a fix the app cannot perform.

              *Odeslat* stays lit beside it. The block is held by the send path, so a dead
              button would be asserting something about a file the app has not looked at
              since that attempt — and the state can end without it, when somebody puts the
              right file back on Drive.

              The button submits the send form rather than a form of its own, so the written
              message travels with the repair and comes back into the fields. Not validated: the
              repair is about the file, and an address still half typed must not stop it.
            */}
            {repair !== 'refile-document' ? null : (
              <div mix={repairStyle}>
                <button
                  form={SEND_FORM_ID}
                  formaction={routes.invoices.refileDocument.href({ id: invoice.id })}
                  formnovalidate
                  mix={secondaryButton}
                  type="submit"
                >
                  Vystavit dokument znovu
                </button>
              </div>
            )}
          </div>
        )}

        {hasRecipient || isRecording ? null : (
          <div mix={warningStyle} role="alert">
            Odběratel nemá e‑mailovou adresu. Doplňte ji na kartě odběratele, nebo doklad odešlete
            jinak a zaznamenejte to přepínačem výš.
          </div>
        )}

        <div mix={columnsStyle}>
          {/*
            One form, one branch at a time. `intent` is what the controller reads to tell the two
            acts apart; `branch` is the switcher, which performs neither — it posts what is typed
            and comes back as the other branch with the text in the fields.

            `replace` on the history: switching branches is one screen changing what it shows, so
            Back should leave the screen rather than walk the presses.
          */}
          <form
            action={routes.invoices.send.href({ id: invoice.id })}
            data-rmx-history="replace"
            id={SEND_FORM_ID}
            method="post"
            mix={stackStyle}
          >
            <CsrfField />
            <input name="kind" type="hidden" value={isReminder ? 'reminder' : 'invoice'} />
            <input name="addressedTo" type="hidden" value={openedWith} />

            <div mix={switcherStyle} role="group">
              {/*
                `formnovalidate` on both: the branch being left still has `required` fields in the
                form, and the browser would refuse to switch away from a half-filled one — which
                is the trap the switch exists to avoid.

                Neither button is `disabled`, as `8b` draws them: pressing the branch you are
                already on redraws it, which is harmless, and a dead control asserts something —
                here, nothing worth asserting. The mark is `aria-current`, read by eye and by a
                screen reader off the same attribute.
              */}
              <button
                aria-current={isRecording ? undefined : 'page'}
                formnovalidate
                mix={switcherOptionStyle}
                name="branch"
                type="submit"
                value="send"
              >
                {isReminder ? 'Odeslat upomínku' : 'Odeslat e‑mailem'}
              </button>
              <button
                aria-current={isRecording ? 'page' : undefined}
                formnovalidate
                mix={switcherOptionStyle}
                name="branch"
                type="submit"
                value="record"
              >
                {isReminder ? 'Upomněl jsem jinak' : 'Odešla mimo aplikaci'}
              </button>
            </div>

            {isRecording ? (
              <div mix={recordStyle}>
                {/*
                  The message, carried and not drawn. The record branch has no use for it — `8b`
                  keeps the fields and the card out of this branch — but the way back does: the
                  draft is read once, so the switch that returns has to post the words again or
                  they are gone at exactly the moment the switcher exists to protect them.
                */}
                <input name="to" type="hidden" value={message.to} />
                <input name="subject" type="hidden" value={message.subject} />
                <input name="body" type="hidden" value={message.body} />
                {copies.map((copy) => (
                  <input key={copy.address} name="copy" type="hidden" value={copy.address} />
                ))}
                <div mix={fieldStyle}>
                  <span mix={labelStyle}>{isReminder ? 'Jak jsem upomněl' : 'Jak odešla'}</span>
                  <div mix={channelStyle}>
                    <label mix={radioStyle}>
                      <input checked name="via" type="radio" value="post" /> Poštou
                    </label>
                    <label mix={radioStyle}>
                      <input name="via" type="radio" value="in-person" /> Osobně
                    </label>
                    <label mix={radioStyle}>
                      <input name="via" type="radio" value="email" /> E‑mailem odjinud
                    </label>
                  </div>
                  <span mix={hintStyle}>
                    Zapíše se do historie dokladu — po měsících je to jediné, z čeho se pozná, proč
                    u faktury není e‑mail.
                  </span>
                </div>

                <div mix={fieldStyle}>
                  <label mix={labelStyle} for="send-on">
                    {isReminder ? 'Datum upomínky' : 'Datum odeslání'}
                  </label>
                  <input
                    class="num"
                    id="send-on"
                    max={today.toString()}
                    mix={inputStyle}
                    name="sentOn"
                    required
                    type="date"
                    value={today.toString()}
                  />
                </div>

                <div mix={actionsStyle}>
                  {/* Primary in this branch: it is the act the branch exists for. */}
                  <button mix={primaryButton} name="intent" type="submit" value="record">
                    {isReminder ? 'Zaznamenat upomínku' : 'Zaznamenat odeslání'}
                  </button>
                  <a href={routes.invoices.detail.href({ id: invoice.id })} mix={secondaryButton}>
                    Zpět na doklad
                  </a>
                </div>
              </div>
            ) : (
              <>
                <div mix={fieldStyle}>
                  <label mix={labelStyle} for="send-to">
                    Komu
                  </label>
                  <input
                    id="send-to"
                    mix={inputStyle}
                    name="to"
                    required
                    type="email"
                    value={message.to}
                  />
                </div>

                {cardEmail === null ? null : (
                  <SaveToCustomer cardEmail={cardEmail} field="send-to" openedWith={openedWith} />
                )}

                {copies.length === 0 ? null : (
                  <div mix={fieldStyle}>
                    <span mix={labelStyle}>Kopie</span>
                    {/*
                  Rows with a checkbox rather than a × on a pill. Removing a copy is not
                  a write: this whole screen is a draft that touches nothing until
                  *Odeslat*, so there is nothing to recompute and no reason to go to the
                  server for it — and a × would be irreversible, which would then need an
                  undo. Unticking is its own undo, and the page keeps its zero scripts.
                */}
                    <div mix={copiesStyle}>
                      {copies.map((copy) => (
                        <label key={copy.address} mix={copyRowStyle}>
                          <input checked name="copy" type="checkbox" value={copy.address} />
                          <span>{copy.address}</span>
                          <span mix={chipSourceStyle}>
                            {copy.source === 'customer' ? 'z karty odběratele' : 'kopie mně'}
                          </span>
                        </label>
                      ))}
                    </div>
                    <span mix={hintStyle}>
                      Odebrání platí jen pro tohle odeslání. Natrvalo se kopie mění na kartě
                      odběratele a v Nastavení.
                    </span>
                  </div>
                )}

                <div mix={fieldStyle}>
                  <label mix={labelStyle} for="send-subject">
                    Předmět
                  </label>
                  <input
                    id="send-subject"
                    mix={inputStyle}
                    name="subject"
                    type="text"
                    value={message.subject}
                  />
                </div>

                <div mix={fieldStyle}>
                  <label mix={labelStyle} for="send-body">
                    Text e‑mailu
                  </label>
                  <textarea
                    id="send-body"
                    mix={[inputStyle, bodyStyle]}
                    name="body"
                    value={message.body}
                  />
                  {/*
                A corrective document's message is not filled from the template at all — `8a`
                composes it here, because the association's own text is written about an
                invoice and may be rewritten into a demand for payment. Saying it stays a
                template would be the same untruth the body used to carry.

                Editing still works the way it does for an invoice: the app composes it, it is
                not that it cannot be changed.
              */}
                  <span mix={hintStyle}>
                    {isCorrection
                      ? 'Text zprávy skládá aplikace — šablona z Nastavení se na opravný doklad nepoužije.'
                      : 'Vychází ze šablony v Nastavení. Úprava tady platí jen pro tento e‑mail.'}
                  </span>
                </div>

                {/*
              `8b` puts the file under the message rather than beside the button: this
              answers "co odchází se zprávou", and the row of buttons answers "co teď
              udělám s formulářem". No *Otevřít PDF* here either — the card carries that
              link, and two of them on one screen would be an invitation to work out how
              they differ.
            */}
                {attachment === null ? null : (
                  <div mix={attachmentStripStyle}>
                    <span class="num">{attachment.name}</span>
                    {attachment.size === null ? null : (
                      <span mix={mutedStyle}>· {attachment.size}</span>
                    )}
                    <span mix={[hintStyle, attachmentEndStyle]}>přiloží se automaticky</span>
                  </div>
                )}

                <div mix={actionsStyle}>
                  {hasRecipient ? (
                    <button mix={primaryButton} name="intent" type="submit" value="email">
                      {isReminder ? 'Poslat upomínku' : 'Odeslat e‑mailem'}
                    </button>
                  ) : null}
                  <a href={routes.invoices.detail.href({ id: invoice.id })} mix={secondaryButton}>
                    Zpět na doklad
                  </a>
                </div>
              </>
            )}
          </form>

          {/*
            Not in the record branch at all — `8b`: *„karta je výpis zásilky a zásilka žádná
            není."* The branch records something that already happened somewhere else, so there
            is nothing on its way out to list.

            A listing of the message, not of the invoice — `8b`: *"Nadpis je slib, tak ať
            platí."* The card used to print the invoice's own splatnost, so on a cash invoice
            it promised a row the message two sections below would not carry, and left out
            the způsob úhrady it would. The money block is therefore `paymentLines`, the same
            function the body prints from, rather than a second reading of the invoice.

            The envelope is above the rule and the money below it, `Příloha` closing the
            envelope block — it is part of what is in the message, not of what the message
            says about the money. It is drawn from what was written down at filing, so the
            screen costs no Drive fetch to say it.
          */}
          {isRecording ? null : (
            <div mix={cardStyle}>
              <h2 mix={cardTitleStyle}>Co odchází</h2>
              <div mix={summaryStyle}>
                <span mix={mutedStyle}>Komu</span>
                <span>{hasRecipient ? message.to : '—'}</span>
                {copies.length === 0 ? null : (
                  <>
                    <span mix={mutedStyle}>Kopie</span>
                    <span mix={summaryCopiesStyle}>
                      {copies.map((copy) => (
                        <span key={copy.address}>{copy.address}</span>
                      ))}
                    </span>
                  </>
                )}
                {attachment === null ? null : (
                  <>
                    <span mix={mutedStyle}>Příloha</span>
                    <span mix={attachmentRowStyle}>
                      {/*
                      `.num` on the name alone. Tokeny 04: the mark wraps one value, not a
                      sentence made of them — which is why "· 84 kB" stands outside it.
                    */}
                      <span class="num">{attachment.name}</span>
                      {attachment.size === null ? null : (
                        <span mix={mutedStyle}>· {attachment.size}</span>
                      )}
                      {/*
                      Right after the size rather than at the far end of the row (`8b`).
                      `Příloha` would otherwise be the one value in the card holding a right
                      edge — `Komu`, `Kopie`, `Částka` and `Splatnost` all end where their
                      text ends — and against a long file name the link would drift away
                      from the value it belongs to.
                    */}
                      <a href={`${documentHref}?mode=inline`} rel="noopener" target="_blank">
                        Otevřít PDF
                      </a>
                    </span>
                  </>
                )}
              </div>
              <div mix={summaryRuleStyle} />
              <div mix={summaryStyle}>
                {paymentLines(invoice).map((line) => (
                  <>
                    <span key={`${line.label}-label`} mix={mutedStyle}>
                      {line.label}
                    </span>
                    <span key={line.label} class={line.numeric ? 'num' : undefined}>
                      {line.value}
                    </span>
                  </>
                ))}
              </div>
              {/*
              The claim about the attachment, made in prose exactly while no row makes it by
              name — `8b`: *"věta o automatické příloze vypadne — řádek říká totéž
              jmenovitě."*

              Nothing about the QR stands here, in either state. Where the QR is is a fact
              about the document rather than about the consignment, and this card is a
              listing of the message: the person reading it is the one sending the invoice,
              not the one who will pay it. The e-mail body tells that other reader, in `8a`.
            */}
              {attachment !== null ? null : (
                <p mix={noteStyle}>
                  PDF se přiloží samo — odchází ten dokument, který je u faktury uložený.
                </p>
              )}
              {/*
              One link, hanging on the claim rather than on the row — `8b`. Without a name
              the claim is the sentence above and the link stands under it; with one the row
              carries both. The name is *Otevřít PDF* rather than *Náhled*: `7k` keeps that
              word for the redrawing from data, and this is the filed file.

              A new panel, because the send screen must stay standing with the written message
              on it — the whole failure page in `document-panel.tsx` is built on that. `panel`
              rather than `karta` in the hint: *karta* is taken twice over in this app, and one
              of them is the card this link sits in.
            */}
              {attachment !== null ? null : (
                <p mix={openDocumentStyle}>
                  <a href={`${documentHref}?mode=inline`} rel="noopener" target="_blank">
                    Otevřít PDF
                  </a>{' '}
                  <span mix={mutedStyle}>otevře se v novém panelu</span>
                </p>
              )}
            </div>
          )}
        </div>
      </Layout>
    )
  }
}
