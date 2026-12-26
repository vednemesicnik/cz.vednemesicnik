import type { Handle } from 'remix/component'
import { AdministratorRemovalDialog } from '@vednemesicnik/ui/administrator-removal-dialog/component.tsx'
import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import type { Section } from '../../data/sections.server.ts'
import { routes } from '../../routes.ts'
import { removalText } from './section-words.ts'

/** The removal asked about, drawn as a dialog over the page (`20b`, `20a`). */
export type RemovalQuestion =
  | { administrator: Administrator; kind: 'administrator' }
  | { kind: 'section'; section: Section }

/** The question of a removal, at its own address over Settings; focus starts on _Zpět_. */
export function RemovalDialog(handle: Handle<{ question: RemovalQuestion }>) {
  return () => {
    let { question } = handle.props

    if (question.kind === 'section') {
      let { section } = question
      return (
        <Dialog maxWidth="480px">
          <DialogTitle>{`Odebrat sekci ${section.name}?`}</DialogTitle>
          <DialogBody>
            <DialogText>{removalText(section.groupEmail)}</DialogText>
          </DialogBody>
          <DialogActionsForm
            action={routes.settings.sections.remove.href({ id: String(section.id) })}
            {...returnMark(routes.settings.index.href())}
          >
            <DialogCancel autofocus href={routes.settings.index.href()}>
              Zpět
            </DialogCancel>
            <Button size="sm" tone="danger" type="submit">
              Odebrat sekci
            </Button>
          </DialogActionsForm>
        </Dialog>
      )
    }

    let { displayName, email, id } = question.administrator
    return (
      <AdministratorRemovalDialog
        action={routes.settings.admins.remove.href({ id })}
        backHref={routes.settings.index.href()}
        displayName={displayName}
        email={email}
        whatStays={tied`Přihlásit se může dál a sekce svých skupin uvidí jako dosud.`}
      />
    )
  }
}
