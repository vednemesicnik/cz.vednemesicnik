import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { AdministratorRemovalDialog } from '@vednemesicnik/ui/administrator-removal-dialog/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { QuestionDialog } from '@vednemesicnik/ui/question-dialog/component.tsx'
import type { Handle } from 'remix/component'

import type { AccessGroup } from '../../../data/access-groups.server.ts'
import { routes } from '../../../routes.ts'

/** The removal asked about, drawn as a dialog over the page. */
export type RemovalQuestion =
  | { administrator: Administrator; kind: 'administrator' }
  | { group: AccessGroup; isLast: boolean; kind: 'group' }

export type RemovalDialogProps = {
  /** Somebody signs for the association, so without a group the standing orders leave drafts. */
  hasSigner: boolean
  question: RemovalQuestion
}

const GROUP_REMOVAL = tied`Členové skupiny do 10 minut ztratí přístup k fakturám a odběratelům. Kdo je členem další skupiny v tomto seznamu, má přístup dál. Faktury, uložené podpisy i samotná skupina v Google Workspace zůstanou.`

function lastGroupRemoval(hasSigner: boolean): string {
  let drafts = hasSigner ? 'Další faktury z pravidel opakování zůstanou jako koncepty. ' : ''
  return tied`Odebíráte poslední skupinu v seznamu. Do 10 minut už nebude moct s fakturami pracovat nikdo, ani správce. ${drafts}Uložené podpisy i samotná skupina v Google Workspace zůstanou.`
}

/** `9m`, the questions before a removal, at their own address over the page. */
export function RemovalDialog(handle: Handle<RemovalDialogProps>) {
  return () => {
    let { hasSigner, question } = handle.props
    if (question.kind === 'administrator') {
      let { displayName, email, id } = question.administrator
      return (
        <AdministratorRemovalDialog
          action={routes.settings.access.removeAdministrator.href({ id })}
          backHref={routes.settings.index.href()}
          displayName={displayName}
          email={email}
          whatStays={tied`K fakturám se dál dostane, pokud je v některé ze skupin s přístupem.`}
        />
      )
    }

    let { email, id, name } = question.group
    return (
      <QuestionDialog
        act="Odebrat skupinu"
        action={routes.settings.access.removeGroup.href({ id })}
        backHref={routes.settings.index.href()}
        subject={{ email, name }}
      >
        <DialogText>{question.isLast ? lastGroupRemoval(hasSigner) : GROUP_REMOVAL}</DialogText>
      </QuestionDialog>
    )
  }
}
