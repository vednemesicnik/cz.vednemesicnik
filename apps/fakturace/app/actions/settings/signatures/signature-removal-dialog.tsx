import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { QuestionDialog } from '@vednemesicnik/ui/question-dialog/component.tsx'
import type { Handle } from 'remix/component'

import type { Person } from '../../../domain/person.ts'
import { routes } from '../../../routes.ts'

/** The signature asked about, and whether its owner signs for the association. */
export type SignatureQuestion = { isSigner: boolean; kind: 'signature'; person: Person }

function consequence({ isSigner, person: { displayName } }: SignatureQuestion): string {
  return isSigner
    ? tied`Podpis se odebere z účtu ${displayName}. Pravidla opakování budou dál používat jméno tohoto účtu, ale bez podpisu. Kdo za spolek podepisuje, změníte v řádku nad seznamem. Vystavené faktury zůstanou beze změny.`
    : tied`Podpis se odebere z účtu ${displayName}. Při vystavení faktury z tohoto účtu se na doklad vytiskne jen jméno. Vystavené faktury zůstanou beze změny.`
}

/** `9n`, the question before a signature is removed, the administrator's own too. */
export function SignatureRemovalDialog(handle: Handle<{ question: SignatureQuestion }>) {
  return () => {
    let { question } = handle.props
    let { displayName, email, id } = question.person
    return (
      <QuestionDialog
        act="Odebrat podpis"
        action={routes.settings.signatures.remove.href({ id })}
        backHref={routes.settings.index.href()}
        subject={{ email, name: displayName }}
      >
        <DialogText>{consequence(question)}</DialogText>
      </QuestionDialog>
    )
  }
}
