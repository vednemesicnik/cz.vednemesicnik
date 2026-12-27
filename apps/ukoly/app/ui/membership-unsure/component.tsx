import type { Handle, RemixNode } from 'remix/component'
import { CalloutActionsForm } from '@vednemesicnik/ui/callout-actions-form/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

const SOME_GROUPS = tied`Zkuste to za chvíli znovu. Členství se nepodařilo ověřit u všech skupin.`

const WORDS = {
  board: { text: tied`Zkuste to za chvíli znovu.`, title: 'Členství teď nelze ověřit' },
  'my-tasks': { text: SOME_GROUPS, title: 'Některé úkoly mohou chybět' },
  overview: { text: SOME_GROUPS, title: 'Na přehledu mohou chybět nástěnky' },
}

export type MembershipUnsureProps = {
  /**
   * What cannot be shown: some of the boards on the overview, some of the person's tasks, or the one
   * board a page is about.
   */
  about: keyof typeof WORDS
  /** What belongs under the sentence, over _Zkusit znovu_. */
  children?: RemixNode
  /** The same page, asked again past the kept answers (`retryHref`). */
  retryHref: string
  /**
   * A form the page was asked with, which _Zkusit znovu_ sends again. A whole page loads then, since
   * the focus starts on what the form was refused for only when a document loads.
   */
  sent?: FormData
}

/** The fields of a form but its token, which the form that sends them again has of its own. */
function textFields(form: FormData): [name: string, value: string][] {
  return [...form].flatMap(([name, value]) =>
    typeof value === 'string' && name !== '_csrf' ? [[name, value]] : [],
  )
}

/**
 * The strip of `10c`: the membership service did not answer about a board's group, so the page
 * says so, with _Zkusit znovu_. It never claims that the person is in no group, and on a board's
 * page it does not name the board.
 */
export function MembershipUnsure(handle: Handle<MembershipUnsureProps>) {
  return () => {
    let { about, children, retryHref, sent } = handle.props
    return (
      <Callout tone="warning">
        <CalloutTitle>{WORDS[about].title}</CalloutTitle>
        {WORDS[about].text}
        {children}
        {sent === undefined ? (
          <CalloutActions>
            <ButtonLink href={retryHref} size="sm" variant="outline">
              Zkusit znovu
            </ButtonLink>
          </CalloutActions>
        ) : (
          <CalloutActionsForm action={retryHref} data-rmx-document>
            {textFields(sent).map(([name, value]) => (
              <input name={name} type="hidden" value={value} />
            ))}
            <Button size="sm" type="submit" variant="outline">
              Zkusit znovu
            </Button>
          </CalloutActionsForm>
        )}
      </Callout>
    )
  }
}
