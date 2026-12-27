import type { Handle } from 'remix/component'
import { QuestionDialog } from '@vednemesicnik/ui/question-dialog/component.tsx'
import { AdministratorRemovalDialog } from '@vednemesicnik/ui/administrator-removal-dialog/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import type { Section } from '../../data/sections.server.ts'
import { routes } from '../../routes.ts'
import { REMOVAL_TEXT } from './section-words.ts'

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
        <QuestionDialog
          act="Odebrat sekci"
          action={routes.settings.sections.remove.href({ id: String(section.id) })}
          backHref={routes.settings.index.href()}
          subject={{ email: section.groupEmail, name: section.name }}
        >
          <DialogText>{REMOVAL_TEXT}</DialogText>
        </QuestionDialog>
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
