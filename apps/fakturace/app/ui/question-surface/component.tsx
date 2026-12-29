import { getContext } from 'remix/middleware/async-context'
import type { Handle } from 'remix/component'

import { wantsCard } from '../public/question-mode.ts'
import { QuestionCard } from '../question-card/component.tsx'
import type { QuestionPageProps } from '../question-page/component.tsx'
import { QuestionPage } from '../question-page/component.tsx'

/**
 * One question, drawn on whichever surface the request asked for.
 *
 * `10a` (90 Adresy a routování) gives the act one path and two ways of being answered on it: with
 * a script the island fetches the card and opens it where the reader stands, without one the
 * same address is a page. Every route that asks something renders this, so neither the choice
 * nor the words are made twice.
 *
 * The request decides rather than the caller, the way `Layout` and `CsrfField` read the
 * address: the render happens inside the request's async context, so `getContext().url` is the
 * `URL` the controller saw. A caller who had to pass the surface could pass the wrong one.
 */
export function QuestionSurface(handle: Handle<QuestionPageProps>) {
  return () => {
    if (!wantsCard(getContext().url)) return <QuestionPage {...handle.props} />

    /* No `Layout`: the answer is the content of a `<Frame>` already standing inside a page, and
       a second `Layout` here would draw a whole document inside the card. */
    return <QuestionCard {...handle.props.question} />
  }
}
