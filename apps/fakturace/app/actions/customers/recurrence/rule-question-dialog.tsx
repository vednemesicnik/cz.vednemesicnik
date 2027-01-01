import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import type { RecurrencePlan } from '../../../domain/recurrence.ts'
import { routes } from '../../../routes.ts'
import { endConsequences } from './rule-question-words.ts'
import { ruleHref } from './rule-record.ts'
import type { RuleState, RuleWaiting } from './rule-state.ts'

/** The two acts that cannot be taken back. */
export type RuleQuestion = 'delete' | 'end'

export type RuleQuestionDialogProps = {
  plan: RecurrencePlan
  question: RuleQuestion
  state: RuleState
  today: Temporal.PlainDate
  waiting: RuleWaiting
}

/** `4f`: asked over the page of the rule, with the focus on _Zpět_. */
export function RuleQuestionDialog(handle: Handle<RuleQuestionDialogProps>) {
  return () => {
    let { plan, question, state, today, waiting } = handle.props
    let isEnd = question === 'end'
    let { [question]: act } = routes.customers.recurrence
    let label = isEnd ? 'Ukončit pravidlo' : 'Smazat pravidlo'
    let paragraphs = isEnd
      ? endConsequences({
          drafts: waiting.drafts.map((draft) => draft.invoice),
          plan,
          state,
          today,
        })
      : [
          tied`Pravidlo zatím nevytvořilo žádnou fakturu ani koncept. Pravidlo se trvale smaže a nepůjde obnovit.`,
        ]

    return (
      <Dialog maxWidth="360px">
        <DialogTitle>{tied`${label} opakování?`}</DialogTitle>
        <DialogBody>
          <DialogText>
            <strong>{plan.name}</strong>
          </DialogText>
          {paragraphs.map((paragraph) => (
            <DialogText key={paragraph}>{paragraph}</DialogText>
          ))}
        </DialogBody>
        <DialogActionsForm
          action={act.href({ id: plan.customerId, planId: plan.id })}
          {...returnMark(ruleHref(plan))}
        >
          <DialogCancel autofocus href={ruleHref(plan)}>
            Zpět
          </DialogCancel>
          <Button size="sm" tone="danger" type="submit">
            {label}
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}
