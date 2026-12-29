import type { Handle } from 'remix/component'

import type { Question } from '../public/question.ts'
import { QUESTION_TITLE_ID, questionBodyStyle, questionTitleStyle } from '../public/question.ts'
import { asCard } from '../public/question-mode.ts'
import { QuestionForm } from '../question-form/component.tsx'

/**
 * A question as the card asks it — the content, and not the plane it stands on.
 *
 * The plane belongs to `public/question-dialog.tsx`, which opens a `<dialog>` where the
 * reader is standing and fetches this from the act's own address. `10a` (90 Adresy a routování)
 * is what splits them: the address belongs to the question, the card is a state, and this
 * side of the split is the half that has words in it.
 *
 * The way out carries no `href`, because on this surface it goes nowhere: the island closes
 * the card and the screen underneath was never left. `question-page/` is the other surface,
 * where the same words are a page and the way out is a link; neither may grow a second set
 * of them.
 */
export function QuestionCard(handle: Handle<Question>) {
  return () => {
    let {
      actKey,
      children,
      closeLabel,
      confirmLabel,
      counterAct,
      danger,
      fields,
      post,
      problem,
      title,
    } = handle.props

    return (
      <>
        {/* The words, not the box: `9g`, *Potvrzení bez odpovědi*, since 11 Sep 2026. The
            banner still stands above the title — `Navigace a hlášky → Dialog`: *„banner nad otázkou,
            tedy nad titulkem"* — but it is drawn by the region the island holds in the
            `<dialog>`, which was on the page before this card replaced the last one. Drawn
            here it would arrive together with its text, which is the shape measured as
            announced unreliably. One box, one carrier: this hands the sentence over. */}
        {problem === undefined ? null : (
          <span data-problem hidden>
            {problem}
          </span>
        )}
        <h2 id={QUESTION_TITLE_ID} mix={questionTitleStyle}>
          {title}
        </h2>
        {children === undefined ? null : <div mix={questionBodyStyle}>{children}</div>}

        {/* The confirmation posts in card shape, so that a refusal comes back as this card
            again — with the banner over it and the fields as they were typed — rather than as
            the question's page. It is the same address either way. */}
        <QuestionForm
          actKey={actKey}
          closeLabel={closeLabel}
          confirmLabel={confirmLabel}
          counterAct={
            counterAct === undefined ? undefined : { ...counterAct, post: asCard(counterAct.post) }
          }
          danger={danger}
          fields={fields}
          post={post === undefined ? undefined : asCard(post)}
        />
      </>
    )
  }
}
