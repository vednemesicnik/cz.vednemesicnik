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

import { routes } from '../../../routes.ts'
import { earlierAcceptance } from './roster-words.ts'

/** Why the decision cannot be made now, with no form to send. */
export type Block =
  /** The roster gave no answer, so nobody can be accepted (`22i`). */
  | { kind: 'accept' }
  /** The person the earlier acceptance wrote has been erased since (`22l`). */
  | { attemptedAt: Temporal.Instant | null; kind: 'erased' }
  /** The roster gave no answer about an acceptance nobody confirmed (`22l`). */
  | { kind: 'finish' }
  /** The same, and until it does the enrolment cannot be refused either (`22m`). */
  | { kind: 'refuse' }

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
        text: tied`Publikace neodpověděla. Není jasné, zda se dřívější přijetí zapsalo. Přihláška čeká dál.`,
        title: tied`Nepřijmout do redakce`,
        warning: tied`Nepřijmout teď nejde`,
      }
  }
}

/**
 * A decision's dialog without its form. _Zkusit znovu_ asks the roster again by opening the same
 * address, and focus starts on it, since it writes nothing.
 */
export function BlockedDialog(handle: Handle<{ block: Block; requestId: string }>) {
  return () => {
    let { block, requestId } = handle.props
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
          <DialogCancel
            autofocus={hasRetry ? undefined : true}
            href={routes.admin.requests.show.href({ id: requestId })}
          >
            Zrušit
          </DialogCancel>
          {hasRetry ? (
            <ButtonLink
              autofocus
              href={(block.kind === 'refuse' ? askRefuse : askAccept).href({ id: requestId })}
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
