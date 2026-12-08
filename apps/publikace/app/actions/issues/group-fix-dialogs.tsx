import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import {
  CREATE_GROUP_LABEL,
  CREATE_GROUP_PENDING_LABEL,
  CREATE_GROUP_UNAVAILABLE_TEXT,
  CREATE_GROUP_UNAVAILABLE_TITLE,
  NEW_GROUP_DIALOG_TEXT,
  NEW_GROUP_DIALOG_TITLE,
} from '../../domain/artwork-group.ts'
import { disconnectedBanner } from '../../domain/drive-account.ts'
import {
  EDIT_GROUP_TEXT,
  EDIT_GROUP_TITLE,
  REMOVE_GROUP_CONFIRM_LABEL,
  SAVE_AND_RENAME_GROUP_LABEL,
  SAVE_GROUP_LABEL,
  SAVE_GROUP_PENDING_LABEL,
} from '../../domain/group-fixes.ts'
import { type IssueFilter, notConnectedDialogMessage } from '../../domain/issue.ts'
import type { FixCallout } from '../../domain/issue-fixes.ts'
import { RENEW_CONFIRM_LABEL, RENEW_GROUP_LINK_TEXT } from '../../domain/link.ts'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { GroupFields } from './group-fields.tsx'
import { FixCalloutView, type ReturnTo } from './issue-parts.tsx'
import type { DriveStatus } from './overview-page.tsx'
import { PageChangeDialogBody } from '../../ui/public/page-change-dialog-body/component.tsx'

/**
 * _Upravit skupinu_ (`12f`) over the detail: where it is sent and where _Zrušit_ leads, the fields
 * as typed with their messages, and the name and note the dialog showed, which the answer checks.
 */
export type EditGroupView = {
  action: string
  callout?: FixCallout
  cancelHref: string
  /** The group's name as stored, which the button compares the field with. */
  currentName: string
  errors: { name: string | null; note: string | null }
  shownName: string
  shownNote: string
  values: { name: string; note: string }
}

/** _Odebrat skupinu_ (`12f`) over the detail: its title, paragraphs, and a Callout once refused. */
export type RemoveGroupView = {
  action: string
  callout?: FixCallout
  cancelHref: string
  paragraphs: readonly string[]
  title: string
}

/**
 * The dialog _Nová skupina obrazových děl_ (`12e`), over the detail or, from a row's „⋯“, over the
 * overview and its filter (`11a`).
 */
export type NewGroupDialogView = {
  action: string
  cancelHref: string
  errors: { name: string | null; note: string | null }
  formKey: string
  /** The page under the dialog, which a refused answer is drawn over again. */
  from: { filter: IssueFilter; returnTo: ReturnTo }
  /** Drive did not answer, or the account is not connected: the fields stay as they were. */
  refusal: 'disconnected' | 'not-connected' | 'unavailable' | null
  values: { name: string; note: string }
}

/** _Vydat nový odkaz ke skupině_ (`02g`) over the detail, with the key of the link it shows. */
export type RenewGroupLinkView = {
  action: string
  cancelHref: string
  shownKey: string
  title: string
}

export type GroupFixView =
  | ({ kind: 'edit' } & EditGroupView)
  | ({ kind: 'remove' } & RemoveGroupView)
  | ({ kind: 'renew' } & RenewGroupLinkView)

/* The form holds the body and the actions, so the fields go with the buttons while the dialog's
   own gaps still fall between them. */
const dialogFormStyle = css({ display: 'contents' })

export function GroupFixDialog(handle: Handle<{ view: GroupFixView }>) {
  return () => {
    let { view } = handle.props
    switch (view.kind) {
      case 'edit':
        return <EditGroupDialog view={view} />
      case 'remove':
        return <RemoveGroupDialog view={view} />
      case 'renew':
        return <RenewGroupLinkDialog view={view} />
    }
  }
}

/**
 * `12f`: the Callout on top, where every fix has it (`12x`), then the two paragraphs that stand
 * the same in every state, so nothing moves while typing, then the fields of `12e`.
 */
function EditGroupDialog(handle: Handle<{ view: EditGroupView }>) {
  return () => {
    let { action, callout, cancelHref, currentName, errors, shownName, shownNote, values } =
      handle.props.view
    let [first, second] = EDIT_GROUP_TEXT
    return (
      <Dialog maxWidth="500px">
        <DialogTitle>{EDIT_GROUP_TITLE}</DialogTitle>
        <form
          action={action}
          method="post"
          mix={dialogFormStyle}
          noValidate
          {...returnMark(cancelHref)}
        >
          <CsrfField />
          <input name="shownName" type="hidden" value={shownName} />
          <input name="shownNote" type="hidden" value={shownNote} />
          <PageChangeDialogBody>
            {callout === undefined ? null : <FixCalloutView callout={callout} />}
            <DialogText>{first}</DialogText>
            <DialogText>{second}</DialogText>
            <RequiredLegend />
            <GroupFields errors={errors} values={values} />
          </PageChangeDialogBody>
          <DialogActions>
            {/* _Uložit a přejmenovat složku_ once the name differs, switched while typing, so the
                editor knows before the step whether it reaches Drive. The switch is not announced:
                the paragraph above the fields says the same, and the button's name is its label. */}
            <PendingSubmit
              cancel={{ href: cancelHref, label: 'Zrušit' }}
              changedLabel={{
                drawn: values.name,
                field: 'name',
                label: SAVE_AND_RENAME_GROUP_LABEL,
                stored: currentName,
              }}
              label={SAVE_GROUP_LABEL}
              pendingLabel={SAVE_GROUP_PENDING_LABEL}
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}

/**
 * `12f`: red only in the button, as `12z`, and the group named in the title in quotes. Focus
 * starts on the way back, so Enter on arrival never removes anything.
 */
function RemoveGroupDialog(handle: Handle<{ view: RemoveGroupView }>) {
  return () => {
    let { action, callout, cancelHref, paragraphs, title } = handle.props.view
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{title}</DialogTitle>
        <PageChangeDialogBody>
          {callout === undefined ? null : <FixCalloutView callout={callout} />}
          {paragraphs.map((paragraph) => (
            <DialogText>{paragraph}</DialogText>
          ))}
        </PageChangeDialogBody>
        <DialogActionsForm action={action} {...returnMark(cancelHref)}>
          <ButtonLink autofocus href={cancelHref} size="sm" variant="ghost">
            Zrušit
          </ButtonLink>
          <Button size="sm" tone="danger" type="submit">
            {REMOVE_GROUP_CONFIRM_LABEL}
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}

/**
 * `02g`: the newsroom's `02d` for one group, its name in the title. Nothing on Drive or in the mail
 * takes part, so it has no Callout.
 */
function RenewGroupLinkDialog(handle: Handle<{ view: RenewGroupLinkView }>) {
  return () => {
    let { action, cancelHref, shownKey, title } = handle.props.view
    let [first, second] = RENEW_GROUP_LINK_TEXT
    return (
      <Dialog maxWidth="460px">
        <DialogTitle>{title}</DialogTitle>
        <PageChangeDialogBody>
          <DialogText>{first}</DialogText>
          <DialogText>{second}</DialogText>
        </PageChangeDialogBody>
        <DialogActionsForm action={action} {...returnMark(cancelHref)}>
          {/* The link the dialog showed, so a renewal another editor made meanwhile is not undone. */}
          <input name="shownKey" type="hidden" value={shownKey} />
          {/* Focus starts on the way back, so Enter on arrival never takes the link away. */}
          <ButtonLink autofocus href={cancelHref} size="sm" variant="ghost">
            Zrušit
          </ButtonLink>
          <Button size="sm" tone="danger" type="submit">
            {RENEW_CONFIRM_LABEL}
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}

/**
 * `12e`, at `/issues/{name}/artwork-groups/new`. A refused name or note comes back with the fields
 * as they were typed; so does a Drive that did not answer, with the step in a Callout above them,
 * as on _Nové vydání_ (`11c`). Asked from the overview, the form says so, as a step dialog's does,
 * and a refusal is drawn over the overview again.
 */
export function NewGroupDialog(
  handle: Handle<{
    dialog: NewGroupDialogView
    driveAccount: { expectedEmail: string; status: DriveStatus }
  }>,
) {
  return () => {
    let { dialog, driveAccount } = handle.props
    let { errors, from, refusal, values } = dialog
    return (
      <Dialog maxWidth="500px">
        <DialogTitle>{NEW_GROUP_DIALOG_TITLE}</DialogTitle>
        <form action={dialog.action} method="post" mix={dialogFormStyle} noValidate>
          <CsrfField />
          <input name="formKey" type="hidden" value={dialog.formKey} />
          <input name="returnTo" type="hidden" value={from.returnTo} />
          {from.returnTo === 'overview' && from.filter !== 'all' ? (
            <input name="state" type="hidden" value={from.filter} />
          ) : null}
          <PageChangeDialogBody>
            {refusal === 'not-connected' ? (
              <Callout tone="warning">
                <p style={{ margin: 0 }}>{notConnectedDialogMessage(driveAccount.expectedEmail)}</p>
              </Callout>
            ) : refusal === 'disconnected' ? (
              <Callout tone="error">
                <p style={{ margin: 0 }}>{disconnectedBanner(driveAccount.expectedEmail)}</p>
              </Callout>
            ) : refusal === 'unavailable' ? (
              <Callout tone="error">
                <CalloutTitle>{CREATE_GROUP_UNAVAILABLE_TITLE}</CalloutTitle>
                <p style={{ margin: 0 }}>{CREATE_GROUP_UNAVAILABLE_TEXT}</p>
              </Callout>
            ) : null}
            <DialogText>{NEW_GROUP_DIALOG_TEXT}</DialogText>
            <RequiredLegend />
            <GroupFields errors={errors} values={values} />
          </PageChangeDialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{ href: dialog.cancelHref, label: 'Zrušit' }}
              label={CREATE_GROUP_LABEL}
              pendingLabel={CREATE_GROUP_PENDING_LABEL}
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
