import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import {
  HELD_MEANWHILE_TEXT,
  HELD_ROLE_TITLE,
  heldRoleText,
  holderCount,
  holderNames,
  REMOVE_ROLE_CONFIRM_LABEL,
  REMOVE_ROLE_TITLE,
  removeRoleTexts,
  RENAME_INSTEAD_TEXT,
  type RoleHolders,
  SHOW_HOLDERS_LABEL,
} from '../../../domain/role-list.ts'
import { STATE_LABELS } from '../../../domain/roster-list.ts'
import type { RosterPerson, RosterState } from '../../../domain/roster.ts'
import { RoleForm, type RoleFormProps } from './public/role-form.tsx'

/** _Přidat roli_ or _Upravit roli_ (`17c`), as typed or as stored. */
export type RoleDialogView = { form: Omit<RoleFormProps, 'csrfToken'>; title: string }

export type RemoveRoleView = {
  action: string
  cancelHref: string
  /** Whether no role is left after this one. */
  isLast: boolean
  isPreselectedForArticles: boolean
  name: string
}

export type HeldRoleView = {
  cancelHref: string
  holders: RoleHolders
  /** Where the roster shows those people. */
  holdersHref: string
  /** Whether nobody had the role when its removal was asked. */
  isHeldMeanwhile: boolean
  name: string
}

export function RoleFormDialog(handle: Handle<{ view: RoleDialogView }>) {
  return () => {
    let { form, title } = handle.props.view
    return (
      <Dialog maxWidth="500px">
        <DialogTitle>{title}</DialogTitle>
        <RoleForm {...form} csrfToken={getCsrfToken(getContext())} />
      </Dialog>
    )
  }
}

/* A name or a count over the sentence that belongs to it. */
const pairStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  overflowWrap: 'anywhere',
  '& > strong': { color: 'var(--text-primary)', fontWeight: 600 },
})

/** `17d`: a role nobody has. Focus starts on the way back, so Enter on arrival removes nothing. */
export function RemoveRoleDialog(handle: Handle<{ view: RemoveRoleView }>) {
  return () => {
    let { action, cancelHref, isLast, isPreselectedForArticles, name } = handle.props.view
    let [consequence, ...others] = removeRoleTexts({ isLast, isPreselectedForArticles })
    return (
      <Dialog maxWidth="460px">
        <DialogTitle>{REMOVE_ROLE_TITLE}</DialogTitle>
        <DialogBody>
          <DialogText mix={pairStyle}>
            <strong>{name}</strong>
            <span>{consequence}</span>
          </DialogText>
          {others.map((text) => (
            <DialogText>{text}</DialogText>
          ))}
        </DialogBody>
        <DialogActionsForm action={action} {...returnMark(cancelHref)}>
          <DialogCancel autofocus href={cancelHref}>
            Zrušit
          </DialogCancel>
          <Button size="sm" tone="danger" type="submit">
            {REMOVE_ROLE_CONFIRM_LABEL}
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}

function HolderGroup(handle: Handle<{ people: readonly RosterPerson[]; state: RosterState }>) {
  return () => {
    let { people, state } = handle.props
    return (
      <DialogText mix={pairStyle}>
        <strong>
          {STATE_LABELS[state]} {people.length}
        </strong>
        <span>{holderNames(people)}</span>
      </DialogText>
    )
  }
}

/** `17d`: a role somebody has, with who has to be given another first and the way to them. */
export function HeldRoleDialog(handle: Handle<{ view: HeldRoleView }>) {
  return () => {
    let { cancelHref, holders, holdersHref, isHeldMeanwhile, name } = handle.props.view
    return (
      <Dialog maxWidth="460px">
        <DialogTitle>{HELD_ROLE_TITLE}</DialogTitle>
        <DialogBody>
          {isHeldMeanwhile ? <DialogText>{HELD_MEANWHILE_TEXT}</DialogText> : null}
          <DialogText mix={pairStyle}>
            <strong>{name}</strong>
            <span>{heldRoleText(holderCount(holders))}</span>
          </DialogText>
          {holders.newsroom.length > 0 ? (
            <HolderGroup people={holders.newsroom} state="newsroom" />
          ) : null}
          {holders.former.length > 0 ? (
            <HolderGroup people={holders.former} state="former" />
          ) : null}
          <DialogText>{RENAME_INSTEAD_TEXT}</DialogText>
        </DialogBody>
        <DialogActions>
          <DialogCancel autofocus href={cancelHref}>
            Zavřít
          </DialogCancel>
          <ButtonLink href={holdersHref} size="sm">
            {SHOW_HOLDERS_LABEL}
          </ButtonLink>
        </DialogActions>
      </Dialog>
    )
  }
}
