import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { Crumb } from '../breadcrumbs/component.tsx'
import type { Question } from '../public/question.ts'
import { QUESTION_MEASURE, questionBodyStyle } from '../public/question.ts'
import type { LayoutEditor } from '../layout-editor.ts'
import { Layout } from '../layout/component.tsx'
import type { PanelSection } from '../panel/component.tsx'
import { QuestionForm } from '../question-form/component.tsx'

/*
 * The measure and nothing else. `10a` (90 Adresy a routování) is explicit that what stands on the
 * page is the content and not the plane it is drawn on — *„Rámeček ani stín tam nejdou … na
 * stránce by to byla plocha nad ničím"* — so there is no background, no border and no shadow
 * here, and the block sits where the page's own text starts.
 */
const blockStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
  maxWidth: QUESTION_MEASURE,
})

export type QuestionPageProps = {
  /** *Faktury vydané / 20260014 / Stornovat* — the trail `10a` draws above the question. */
  breadcrumbs?: Crumb[]
  /** Where refusal goes: the screen this question belongs to. */
  closeHref: string
  editor: LayoutEditor
  /** The screen the question was asked on, for the act to come back to. */
  from?: string
  question: Question
  section?: PanelSection
}

/**
 * A question at an address of its own (`10a`): the sentence about the consequence, the fields and
 * the two buttons in the body of the page, at the measure of a card, under a trail. The question is
 * the page's own heading, and a refusal stands in the page's banner directly under it.
 */
export function QuestionPage(handle: Handle<QuestionPageProps>) {
  return () => {
    let { breadcrumbs, closeHref, editor, from, question, section } = handle.props

    return (
      <Layout
        banner={question.problem}
        breadcrumbs={breadcrumbs}
        editor={editor}
        heading={question.title}
        section={section}
        title={question.title}
      >
        <div mix={blockStyle}>
          {question.children === undefined ? null : (
            <div mix={questionBodyStyle}>{question.children}</div>
          )}

          <QuestionForm
            actKey={question.actKey}
            closeHref={closeHref}
            closeLabel={question.closeLabel}
            confirmLabel={question.confirmLabel}
            counterAct={question.counterAct}
            danger={question.danger}
            fields={question.fields}
            from={from}
            post={question.post}
          />
        </div>
      </Layout>
    )
  }
}
