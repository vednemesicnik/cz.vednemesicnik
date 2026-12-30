import type { Handle } from 'remix/component'

import { RemovalDialog, type RemovalQuestion } from './access/removal-dialog.tsx'
import { SignatoryDialog, type SignatoryQuestion } from './signatures/signatory-dialog.tsx'
import {
  SignatureRemovalDialog,
  type SignatureQuestion,
} from './signatures/signature-removal-dialog.tsx'
import { SettingDialog, type ValueQuestion } from './values/setting-dialog.tsx'

/** What stands over Settings at an address of its own. */
export type SettingsQuestion =
  | RemovalQuestion
  | SignatoryQuestion
  | SignatureQuestion
  | ValueQuestion

export type SettingsDialogProps = {
  /** Whether standing orders issue under somebody who has to be in a group. */
  leavesDrafts: boolean
  question: SettingsQuestion
}

/** The dialog of the question over the page. */
export function SettingsDialog(handle: Handle<SettingsDialogProps>) {
  return () => {
    let { leavesDrafts, question } = handle.props
    if (question.kind === 'value') return <SettingDialog question={question} />
    if (question.kind === 'signatory') return <SignatoryDialog question={question} />
    if (question.kind === 'signature') return <SignatureRemovalDialog question={question} />
    return <RemovalDialog leavesDrafts={leavesDrafts} question={question} />
  }
}
