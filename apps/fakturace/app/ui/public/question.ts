import type { RemixNode } from 'remix/component'
import { css } from 'remix/component'

/**
 * What a question is, and the look its page shares with the island that asks about unsaved
 * changes over the form.
 *
 * In `public/` because that island is a browser module and may import nothing outside it, while the
 * server may import in freely.
 */

/** How wide a question is: one column, on the measure `Navigace a hlášky → Dialog` draws. */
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

/** One question, said once: its words, its fields and where its answer posts. */
export type Question = {
  /**
   * What makes a second press of *this* drawing a repeat rather than a second act.
   *
   * Minted by the server each time the question is drawn and carried back by the form, so the
   * store can recognise a press whose answer was lost and answer it as it answered the first —
   * `domain/invoice.ts`, `ActKey`. Absent on a question whose confirm is gone.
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

/** The sentence under the title. */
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
  position: 'relative',
  width: '100%',
})
