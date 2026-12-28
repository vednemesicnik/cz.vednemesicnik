import type { RemixNode } from 'remix/component'
import { css } from 'remix/component'

/**
 * What both surfaces of a question share: its measure, its two type styles, and — for the
 * card — the plane it is drawn on.
 *
 * In `public/` because the island that opens the card is a browser module and may import
 * nothing outside it, while the server may import in freely. That is what keeps one measure
 * for the card and the page: `10a` (90 Adresy a routování) prints the page's question *„na míře
 * karty"*, and two constants would drift.
 */

/**
 * How wide a question is allowed to be, on either surface.
 *
 * `Navigace a hlášky → Dialog` keeps the card on one column and on the measure it is drawn at.
 * Needing to widen it is the signal that the act has outgrown a question altogether —
 * *„šířka je příznak, ne pravidlo"*.
 */
export const QUESTION_MEASURE = '440px'

/**
 * A third act in a card: the same question answered from the other side — *Odebrat platbu* in the
 * card that edits the payment.
 *
 * `Navigace a hlášky → Dialog`, *Třetí akt v kartě*, allows one only when all three hold: **the same
 * subject** (one payment, not the document), **reversible** — it is sent without asking, and a
 * card does not confirm a confirmation — and **no other way in**, since an act with a door
 * elsewhere does not belong in somebody else's card.
 */
export type CounterAct = {
  label: string
  /** Where it posts, with the card's own fields and key. */
  post: string
}

/**
 * One question, said once — everything about it except which surface asks it.
 *
 * The card is handed this and draws it over the screen the act was chosen on; the page is
 * handed the same object and prints it in its body. Two callers, one set of words, which is
 * the whole of what `10a` (90 Adresy a routování) asks for — *„dvě podoby jedné otázky by měly
 * dva titulky, dvě sady polí a rozešly by se"*.
 */
export type Question = {
  /**
   * What makes a second press of *this* drawing a repeat rather than a second act.
   *
   * Minted by the server each time the question is drawn and carried back by the form, so the
   * store can recognise a press whose answer was lost and answer it as it answered the first —
   * `domain/invoice.ts`, `ActKey`. Absent on a question nothing performs: one whose confirm is
   * gone, and `signOutQuestion`.
   */
  actKey?: string
  /** What happens, in a sentence. The title asks; this answers. */
  children?: RemixNode
  /** "Zrušit" where something was being started, "Zpět" where it was only being read. */
  closeLabel?: string
  /**
   * The last crumb of the question's page, where the confirm is not the act the address names.
   *
   * Otherwise the crumb is the confirm's word, which is the act's. The storno of a settled invoice
   * confirms *Vrátit mezi nezaplacené* at the storno's address, and the trail still says where
   * the reader is.
   */
  crumb?: string
  /** The act the other way round, drawn as a word at the foot — see `QuestionForm`. */
  counterAct?: CounterAct
  /** Absent when there is nothing to press — see `QuestionForm`. */
  confirmLabel?: string
  /** Irreversible. Turns the confirm red. */
  danger?: boolean
  /** Extra fields to submit with the confirmation — a date, a reason. */
  fields?: RemixNode
  /** Where the confirmation posts. Absent together with `confirmLabel`. */
  post?: string
  /**
   * Why the act was refused, when the refusal is about the document itself.
   *
   * `9g` draws it as a banner over the question rather than as a page of its own: the
   * refusal happened where the person is standing, and a whole page for it would cost them
   * everything they had typed. It arrives with no `confirmLabel`, because the question is
   * dead and a confirm that cannot succeed is the unreachable primary action `Seznam faktur`
   * refuses elsewhere.
   *
   * **The other half of `9g`'s split is not here.** A refusal a control on this card could
   * fix stands under that control, so it is drawn inside `fields` by whoever builds them —
   * `ui/invoice-questions.tsx` for the six acts — and the pair of buttons stays.
   */
  problem?: string
  /** A question, naming the document it is about. */
  title: string
}

/**
 * What the screen says when the question never arrived.
 *
 * `9g`, in the note *První natažení karty*: the card does not open and the message is drawn where
 * the person is still standing.
 *
 * **The instruction comes first and the reason second** — `docs/copy-context.md`: *„Chybová věta
 * říká, co udělat, ne co se stalo špatně"*, and *„Důvod patří za pomlčku"*. What to do is the
 * half the reader can act on, and it is one click away: the control they pressed is still on the
 * screen and still works, which is also why the banner carries no action of its own.
 *
 * **`akce se neprovedla` is the exact claim the app can make.** The question is fetched with a
 * read; the act itself is only posted once the card has been confirmed, which never happened. It
 * is `problem-page.tsx`'s wording for the same fact, kept identical on purpose.
 *
 * It says nothing about the screen being up to date, which would be the tempting second half: a
 * read that failed proves nothing about what may have changed elsewhere.
 *
 * At `--font-size-xs` it is one line at every width the app is drawn at, the narrowest — 298 px
 * of text on a 390 px window — included.
 */
export const QUESTION_UNREACHABLE = 'Zkuste to znovu — akce se neprovedla.'

/**
 * What the card says when the act was sent and no usable answer came back.
 *
 * `9g`, in the note *Potvrzení bez odpovědi*, since 11 Sep 2026: the sentence stands above the
 * card's footer, the confirm stays, and it is one sentence for every act.
 *
 * **It is not {@link QUESTION_UNREACHABLE}, and the difference is what the app may claim.**
 * There the question is a read and the act was never posted, so *akce se neprovedla* is true.
 * Here the act went out. A connection that dies after the server has written, and a redirect
 * whose follow-up never lands, look from the browser exactly like a request that never left —
 * so the sentence says the answer is missing and stops there.
 *
 * **What to do is the press again**, and the confirm is still standing to take it: the key the
 * question was drawn with is still in the card, so the store recognises the second press as the
 * first one and answers it the same way rather than writing the money twice — `domain/invoice.ts`,
 * `wasPressed`. That is what lets the sentence advise anything at all; without it the only honest
 * advice was to go and look.
 *
 * The middle half stands because `9g` fixed the shape at two halves and a *what next*, and only
 * the last of the three changed. The copywriter argued it has stopped earning its place now that
 * the retry is safe — that is a question for design and not a decision to take here.
 */
export const ACT_UNANSWERED =
  'Odpověď nepřišla — není jisté, zda se akce provedla. Stiskněte potvrzení znovu.'

/**
 * What names the card for assistive technology.
 *
 * The two ends of `aria-labelledby` sit on either side of a frame — the island draws the
 * `<dialog>`, the server draws the title inside it — so `handle.id` cannot pair them and a
 * fixed id is what is left. One card is open at a time, so the document never holds two.
 */
export const QUESTION_TITLE_ID = 'question-title'

/*
 * `tight` because 04 gives it to headings from `md` up by role rather than by size, and a
 * question's title is a heading that happens to sit one step below a screen's.
 */
export const questionTitleStyle = css({
  fontSize: 'var(--font-size-md)',
  fontWeight: 600,
  letterSpacing: 'var(--tracking-tight)',
  lineHeight: 'var(--line-height-md)',
  margin: 0,
})

/** The sentence under the title, on both surfaces. */
export const questionBodyStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

/**
 * The plane the card stands on: the `<dialog>` element itself, filling the window.
 *
 * **The dimming is the element's own background and not `::backdrop`.** `::backdrop` neither
 * inherits nor is inherited, so `var(--color-overlay)` reaches it in no browser this app
 * promises — and a second literal for the same colour is how a token comes to have two
 * values. Sizing the element to the window instead costs nothing the modal gives us:
 * `showModal()` still puts it in the top layer, still makes the rest of the document inert,
 * still traps focus and still answers Escape.
 *
 * A click on this plane is a click on the dialog rather than on its backdrop, which is the
 * other half of why it is drawn here: `closedby` defaults to `closerequest` for a modal, so
 * the card does not light-dismiss — *„klik mimo nezavírá"* falls out of the platform.
 */
export const cardSurfaceStyle = css({
  alignItems: 'flex-start',
  background: 'var(--color-overlay)',
  border: 'none',
  display: 'none',
  height: '100dvh',
  justifyContent: 'center',
  maxHeight: 'none',
  maxWidth: 'none',
  padding: '10vh 20px 20px',
  width: '100vw',

  /* A `<dialog>` is `display: none` until it opens, and a `display` of ours would override
     that and leave the card on the page. Only the open state gets the box. */
  '&[open]': { display: 'flex' },

  /* The card is what scrolls, not the window behind it: a question with six fields is
     taller than a short window, and the plane it stands on has nowhere to go. */
  overflow: 'auto',
})

export const cardBoxStyle = css({
  /* `--color-surface-raised`, not `--color-surface`: the card floating over a dimmed page is
     not part of the page's own stack of greys. */
  background: 'var(--color-surface-raised)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
  height: 'fit-content',
  maxWidth: QUESTION_MEASURE,
  padding: '24px 26px',
  width: '100%',
})
