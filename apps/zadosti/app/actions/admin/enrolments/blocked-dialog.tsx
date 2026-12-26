import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { clockTime } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import { earlierAcceptance, REFUSAL_OBSTRUCTED, type RefusalObstacle } from './roster-words.ts'
import { type OpenedRequest, requestHref } from '../requests/queue-view.ts'

/** Why the decision cannot be made now, with no form to send. */
export type Block =
  /** The roster gave no answer, so nobody can be accepted (`22i`). */
  | { kind: 'accept' }
  /** The person the earlier acceptance wrote has been erased since (`22l`). */
  | { attemptedAt: Temporal.Instant | null; kind: 'erased' }
  /** The roster gave no answer about an acceptance nobody confirmed (`22l`). */
  | { kind: 'finish' }
  /** Until it is known what became of that acceptance, the enrolment cannot be refused (`22m`). */
  | { kind: 'refuse'; obstacle: RefusalObstacle }

function wordsOf(block: Block): { text: string; title: string; warning: string } {
  switch (block.kind) {
    case 'accept':
      return {
        text: tied`Bez odpovědi Publikace nelze ověřit, kdo už v soupisce je. Přihláška čeká dál.`,
        title: tied`Přijmout do redakce`,
        warning: tied`Přijmout teď nejde`,
      }
    case 'erased':
      return {
        text: tied`Můžete už jen zvolit Nepřijmout. Publikace ${earlierAcceptance(block.attemptedAt)} zapsala, ale zájemce už v soupisce není.`,
        title: tied`Dokončit přijetí`,
        warning: tied`Dokončit přijetí nejde`,
      }
    case 'finish':
      return {
        text: tied`Publikace znovu neodpověděla. Stále není jasné, jestli se přijetí zapsalo. Přihláška čeká dál.`,
        title: tied`Dokončit přijetí`,
        warning: tied`Přijmout teď nejde`,
      }
    case 'refuse':
      return {
        text:
          block.obstacle === 'unanswered'
            ? tied`Publikace neodpověděla. Není jasné, zda se dřívější přijetí zapsalo. Přihláška čeká dál.`
            : tied`Zkuste to po ${clockTime(block.obstacle.landsUntil)}. V Publikaci zatím přijetí není zapsané, ale ještě se může zapsat. Přihláška čeká dál.`,
        title: tied`Nepřijmout do redakce`,
        warning: REFUSAL_OBSTRUCTED,
      }
  }
}

/**
 * A decision's dialog without its form. _Zkusit znovu_ asks the roster again by opening the same
 * address, and focus starts on it, since it writes nothing.
 */
export function BlockedDialog(handle: Handle<{ block: Block; opened: OpenedRequest }>) {
  return () => {
    let { block, opened } = handle.props
    let { text, title, warning } = wordsOf(block)
    let { askAccept, askRefuse } = routes.admin.enrolments
    let hasRetry = block.kind !== 'erased'
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{title}</DialogTitle>
        <DialogBody>
          <Callout tone="error">
            <CalloutTitle>{warning}</CalloutTitle>
            {text}
          </Callout>
        </DialogBody>
        <DialogActions>
          <DialogCancel autofocus={hasRetry ? undefined : true} href={requestHref(opened)}>
            Zrušit
          </DialogCancel>
          {hasRetry ? (
            <ButtonLink
              autofocus
              href={requestHref(opened, block.kind === 'refuse' ? askRefuse : askAccept)}
              size="sm"
            >
              Zkusit znovu
            </ButtonLink>
          ) : null}
        </DialogActions>
      </Dialog>
    )
  }
}
