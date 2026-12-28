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
  editor?: LayoutEditor
  orgName?: string
  question: Question
  section?: PanelSection
}

/**
 * A question as a screen, for the browser that reaches its address without a script.
 *
 * `10a` (90 Adresy a routování), *Bez skriptu je otázka stránka*: *„Tiskne se tedy obsah: titulek s
 * otázkou, věta o důsledku, pole a dvě tlačítka v běžném těle stránky, vlevo, na míře karty, a
 * nad tím drobeček."* The title is the page's own heading rather than a second one inside the
 * body, which is what puts the trail above it without any furniture of its own.
 *
 * No `dialog` slot and no `inert`: there is no screen underneath to switch off. What the card
 * and this share is `QuestionForm`, so the fields and the two buttons cannot come to disagree —
 * the reason design refused a second drawing rather than a reason of ours.
 *
 * A refusal stands in the page's own banner slot, which is where `9g` puts a state that lasts —
 * directly under the heading, and the heading here is the question itself. The card has no such
 * slot and draws the same words over its title.
 */
export function QuestionPage(handle: Handle<QuestionPageProps>) {
  return () => {
    let { breadcrumbs, closeHref, editor, orgName, question, section } = handle.props

    return (
      <Layout
        banner={question.problem}
        breadcrumbs={breadcrumbs}
        editor={editor}
        heading={question.title}
        orgName={orgName}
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
            post={question.post}
          />
        </div>
      </Layout>
    )
  }
}
