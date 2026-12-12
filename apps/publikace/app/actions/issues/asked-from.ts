import { type IssueFilter, parseIssueFilter } from '../../domain/issue.ts'
import type { ReturnTo } from './issue-parts.tsx'
import { formText } from './page-context.ts'
import type { PageContext } from './render.tsx'

/** The overview's filter, which `/issues/new` carries in its address as `/` does (`11a`). */
export function overviewFilterOf(context: PageContext): IssueFilter {
  return parseIssueFilter(context.url.searchParams.get('state'))
}

/** Where a dialog of `12g`, `12h` was asked from: `?from=overview` and its filter, or the detail. */
export function askedFrom(context: PageContext): { filter: IssueFilter; returnTo: ReturnTo } {
  let isOverview = context.url.searchParams.get('from') === 'overview'
  return {
    filter: isOverview ? overviewFilterOf(context) : 'all',
    returnTo: isOverview ? 'overview' : 'detail',
  }
}

/** The same, from the dialog's form. */
export function answeredFrom(context: PageContext): { filter: IssueFilter; returnTo: ReturnTo } {
  let isOverview = formText(context, 'returnTo') === 'overview'
  return {
    filter: isOverview ? parseIssueFilter(formText(context, 'state')) : 'all',
    returnTo: isOverview ? 'overview' : 'detail',
  }
}
