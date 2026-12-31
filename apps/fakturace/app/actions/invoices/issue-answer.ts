import type { IssueLanding } from '../../ui/invoice-actions.ts'
import {
  ISSUE_INTENT,
  ISSUE_LANDING_FIELD,
  REMEMBER_ROW,
  readIssueLanding,
} from '../../ui/invoice-actions.ts'

/**
 * Which variant the panel's radios chose.
 *
 * A submission carrying no variant is one whose radios never reached the browser; the act then
 * does the least, which is what {@link readIssueLanding} falls back to.
 */
export function chosenLanding(formData: FormData): IssueLanding {
  return readIssueLanding(String(formData.get(ISSUE_LANDING_FIELD) ?? ''))
}

/** Whether `5d`'s last panel row was ticked. */
export function remembersDelivery(formData: FormData): boolean {
  return formData.get(REMEMBER_ROW.name) !== null
}

/**
 * Which of `5d`'s acts a form submission is asking for, or null where it is asking to save.
 *
 * Two fields rather than one, because the panel and the button are two controls: the button
 * says *this is the issuing act* and the panel's radios say *which one*.
 */
export function issueIntent(intent: string, formData: FormData): IssueLanding | null {
  return intent === ISSUE_INTENT ? chosenLanding(formData) : null
}
