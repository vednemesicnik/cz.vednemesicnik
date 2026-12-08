import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import {
  CLOSE_ANYWAY_LABEL,
  CLOSE_CONFIRM_LABEL,
  CLOSE_DIALOG_NOTE,
  CLOSE_DIALOG_TEXT,
  closeDialogTitle,
  type Issue,
  type IssueFilter,
  issueFilterSearch,
  type IssueState,
  issueState,
  REOPEN_CONFIRM_LABEL,
  REOPEN_DIALOG_TEXT,
  reopenDialogTitle,
  NAME_HINT,
  STATE_LABELS,
} from '../../domain/issue.ts'
import type { ActionMenuItem } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import {
  canRemove,
  canRename,
  type FixCallout,
  type IssueContents,
  REMOVE_ISSUE_LABEL,
  REMOVE_CONFIRM_LABEL,
  removeDialogText,
  removeDialogTitle,
  RENAME_CONFIRM_LABEL,
  RENAME_DIALOG_TITLE,
  RENAME_ISSUE_LABEL,
  RENAME_PENDING_LABEL,
  renameDialogText,
} from '../../domain/issue-fixes.ts'
import { routes } from '../../routes.ts'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutGroup } from '@vednemesicnik/ui/public/callout-group/component.tsx'
import { CalloutList } from '@vednemesicnik/ui/public/callout-list/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { CalloutParts } from '@vednemesicnik/ui/public/callout-parts/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { SelectedField } from '@vednemesicnik/ui/public/selected-field/component.tsx'
import { StatusTag, type StatusTone } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { CalloutActionsForm } from '@vednemesicnik/ui/callout-actions-form/component.tsx'
import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { PageChangeDialogBody } from '../../ui/public/page-change-dialog-body/component.tsx'

/** `01c`: pink waits for you, blue is in motion, grey is out of play. */
const STATE_TONES: Record<IssueState, StatusTone> = {
  active: 'running',
  closed: 'neutral',
  unfinished: 'problem',
}

export function IssueStateTag(handle: Handle<{ state: IssueState }>) {
  return () => (
    <StatusTag tone={STATE_TONES[handle.props.state]}>{STATE_LABELS[handle.props.state]}</StatusTag>
  )
}

export type ReturnTo = 'detail' | 'overview'

/**
 * Where the button stands: the dialog's action row with _Zavřít_ (`11d`), the Callout of the
 * detail (`12i`), or a row of the overview and the line under it on a phone (`11d`, `11e`).
 */
export type FinishPlacement = 'callout' | 'dialog' | 'row'

/**
 * _Dokončit vydání_ as a form of its own, wherever it stands. It acts at once, without a
 * question, because it takes nothing and creates nothing twice (`11d`, `12i`). `returnTo` says
 * which page the answer goes back to, and `filter` is the overview's, which an answer back to
 * the overview and _Zavřít_ in the dialog keep (`11a`); the detail has none to keep.
 */
export function FinishIssueForm(
  handle: Handle<{
    filter?: IssueFilter
    issue: Issue
    placement: FinishPlacement
    returnTo: ReturnTo
  }>,
) {
  return () => {
    let { filter = 'all', issue, placement, returnTo } = handle.props
    let isDialog = placement === 'dialog'
    let action = routes.issues.finish.href({ name: issue.name })
    let fields = (
      <>
        <input name="returnTo" type="hidden" value={returnTo} />
        {returnTo === 'overview' && filter !== 'all' ? (
          <input name="state" type="hidden" value={filter} />
        ) : null}
        <PendingSubmit
          cancel={
            isDialog
              ? { href: `${routes.home.href()}${issueFilterSearch(filter)}`, label: 'Zavřít' }
              : undefined
          }
          label="Dokončit vydání"
          pendingLabel="Vydání se dokončuje…"
          variant={isDialog ? 'solid' : 'outline'}
        />
      </>
    )

    if (isDialog) return <DialogActionsForm action={action}>{fields}</DialogActionsForm>
    if (placement === 'callout') {
      return <CalloutActionsForm action={action}>{fields}</CalloutActionsForm>
    }

    return (
      <form action={action} method="post">
        <CsrfField />
        {fields}
      </form>
    )
  }
}

/**
 * _Uzavřít vydání_ (`12g`), _Znovu otevřít_ (`12h`), _Přejmenovat vydání_ (`12v`) or _Odebrat
 * vydání_ (`12w`), at its own address over the page it was asked from, which the answer goes back
 * to with the overview's filter kept (`11a`).
 */
export type IssueStepDialogView = {
  /** Why the last answer refused, in the dialog over the field or the text. */
  callout?: FixCallout
  /** Why the typed name was refused, under the field (`12v`). */
  fieldError?: string
  filter: IssueFilter
  /** Whether the deployment names a Registr, for the sentence about the record (`12v`, `12w`). */
  hasRegistry?: boolean
  issue: Issue
  kind: 'close' | 'remove' | 'rename' | 'reopen'
  /** The name in the field, as typed. */
  name?: string
  returnTo: ReturnTo
  /** What still lacks consent, only when closing and only when something does. */
  warning: string | null
}

/** Where the answer and _Zrušit_ lead: the detail, or the overview with its filter. */
export function stepBackHref(issue: Issue, returnTo: ReturnTo, filter: IssueFilter): string {
  return returnTo === 'overview'
    ? `${routes.home.href()}${issueFilterSearch(filter)}`
    : routes.issues.show.href({ name: issue.name })
}

/** The address of the dialog, from the detail or from a row of the overview. */
export function stepDialogHref(
  kind: IssueStepDialogView['kind'],
  issue: Issue,
  returnTo: ReturnTo,
  filter: IssueFilter = 'all',
): string {
  let route = {
    close: routes.issues.askClose,
    remove: routes.issues.askRemove,
    rename: routes.issues.askRename,
    reopen: routes.issues.askReopen,
  }[kind]
  return askedHref(route.href({ name: issue.name }), returnTo, filter)
}

/** _Nová skupina obrazových děl_ (`12e`), over the detail or over a row of the overview (`11a`). */
export function newGroupHref(
  issue: Issue,
  returnTo: ReturnTo,
  filter: IssueFilter = 'all',
): string {
  return askedHref(routes.issues.newGroup.href({ name: issue.name }), returnTo, filter)
}

/* A dialog's address as it is asked from the overview: `?from=overview`, with its filter. */
function askedHref(href: string, returnTo: ReturnTo, filter: IssueFilter): string {
  if (returnTo === 'detail') return href
  let query = new URLSearchParams({ from: 'overview' })
  if (filter !== 'all') query.set('state', filter)
  return `${href}?${query}`
}

/**
 * _Přejmenovat vydání…_ and _Odebrat vydání…_, each only where it can go through (`12u`): a rename
 * for an issue that is not closed, a removal for one with no article and no group.
 */
export function fixItems(
  issue: Issue,
  contents: IssueContents,
  returnTo: ReturnTo,
  filter: IssueFilter = 'all',
): ActionMenuItem[] {
  let items: ActionMenuItem[] = []
  if (canRename(issue)) {
    items.push({
      href: stepDialogHref('rename', issue, returnTo, filter),
      isSameTab: true,
      label: RENAME_ISSUE_LABEL,
    })
  }
  if (canRemove(contents)) {
    items.push({
      href: stepDialogHref('remove', issue, returnTo, filter),
      isSameTab: true,
      label: REMOVE_ISSUE_LABEL,
    })
  }
  return items
}

/** Groups of items with a line between every two that are not empty. */
export function withSeparators(groups: readonly (readonly ActionMenuItem[])[]): ActionMenuItem[] {
  let items: ActionMenuItem[] = []
  for (let group of groups) {
    if (group.length === 0) continue
    if (items.length > 0) items.push({ isSeparator: true })
    items.push(...group)
  }
  return items
}

/*
 * Closing is red only in the dialog's button, because it takes the links and the jobs away;
 * reopening only gives them back, so its button is the plain primary one (`12g`, `12h`).
 */
export function IssueStepDialog(handle: Handle<{ step: IssueStepDialogView }>) {
  return () => {
    let { step } = handle.props
    if (step.kind === 'rename') return <RenameIssueDialog step={step} />
    if (step.kind === 'remove') return <RemoveIssueDialog step={step} />
    let { filter, issue, kind, returnTo, warning } = step
    let isClosing = kind === 'close'
    let action = (isClosing ? routes.issues.close : routes.issues.reopen).href({
      name: issue.name,
    })

    return (
      <Dialog maxWidth={isClosing ? '480px' : '380px'}>
        <DialogTitle>
          {isClosing ? closeDialogTitle(issue.name) : reopenDialogTitle(issue.name)}
        </DialogTitle>
        <PageChangeDialogBody>
          {isClosing ? (
            <>
              <DialogText>{CLOSE_DIALOG_TEXT}</DialogText>
              {warning === null ? null : (
                <Callout tone="warning">
                  <p style={{ margin: 0 }}>{warning}</p>
                </Callout>
              )}
              <DialogText>{CLOSE_DIALOG_NOTE}</DialogText>
            </>
          ) : (
            <DialogText>{REOPEN_DIALOG_TEXT}</DialogText>
          )}
        </PageChangeDialogBody>
        <DialogActionsForm action={action} {...returnMark(stepBackHref(issue, returnTo, filter))}>
          <input name="returnTo" type="hidden" value={returnTo} />
          {returnTo === 'overview' && filter !== 'all' ? (
            <input name="state" type="hidden" value={filter} />
          ) : null}
          {/* Focus starts on the way back, so Enter on arrival changes nothing. */}
          <ButtonLink
            autofocus
            href={stepBackHref(issue, returnTo, filter)}
            size="sm"
            variant="ghost"
          >
            Zrušit
          </ButtonLink>
          <Button size="sm" tone={isClosing ? 'danger' : 'primary'} type="submit">
            {isClosing
              ? warning === null
                ? CLOSE_CONFIRM_LABEL
                : CLOSE_ANYWAY_LABEL
              : REOPEN_CONFIRM_LABEL}
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}

/**
 * The step as the heading, a list of links when there are many, and what came of it. What came
 * of it stands 6 px under a list or the last place's list, as `12v` and `12w` draw it.
 */
export function FixCalloutView(handle: Handle<{ callout: FixCallout }>) {
  return () => {
    let { groups, list, text, title } = handle.props.callout
    let hasList = list !== undefined || groups !== undefined
    return (
      <Callout tone="error">
        <CalloutTitle>
          <CalloutParts parts={title} />
        </CalloutTitle>
        {list === undefined ? null : (
          <CalloutList>
            {list.map((item) => (
              <li>
                <CalloutParts parts={[item]} />
              </li>
            ))}
          </CalloutList>
        )}
        {groups?.map((group) => (
          <>
            <CalloutGroup>
              <CalloutParts parts={group.lead} />
            </CalloutGroup>
            <CalloutList>
              {group.list.map((item) => (
                <li>
                  <CalloutParts parts={[item]} />
                </li>
              ))}
            </CalloutList>
          </>
        ))}
        <p style={{ margin: hasList ? '6px 0 0' : 0 }}>
          <CalloutParts parts={text} />
        </p>
      </Callout>
    )
  }
}

/** The fields every answer of `12v` and `12w` needs to find the issue and its way back. */
function StepFields(handle: Handle<{ step: IssueStepDialogView }>) {
  return () => {
    let { filter, issue, returnTo } = handle.props.step
    return (
      <>
        <input name="id" type="hidden" value={String(issue.id)} />
        <input name="shownName" type="hidden" value={issue.name} />
        <input name="returnTo" type="hidden" value={returnTo} />
        {returnTo === 'overview' && filter !== 'all' ? (
          <input name="state" type="hidden" value={filter} />
        ) : null}
      </>
    )
  }
}

/* The form holds the body and the actions, so the field goes with the button while the dialog's
   own gaps still fall between them. */
const dialogFormStyle = css({ display: 'contents' })

/**
 * `12v`: the field and the rules of `11d`. The form carries the issue's ID and the name it
 * showed, so a rename meanwhile is told apart from a typo in the address (`15d`). The answer
 * takes seconds with thirty articles, so the buttons lock and the spinner turns, as in `11d`.
 */
function RenameIssueDialog(handle: Handle<{ step: IssueStepDialogView }>) {
  return () => {
    let { step } = handle.props
    let { callout, fieldError, filter, hasRegistry = false, issue, name, returnTo } = step
    let [first, second] = renameDialogText(issueState(issue), hasRegistry)
    return (
      <Dialog maxWidth="460px">
        <DialogTitle>{RENAME_DIALOG_TITLE}</DialogTitle>
        <form
          action={routes.issues.rename.href({ name: issue.name })}
          method="post"
          mix={dialogFormStyle}
          noValidate
        >
          <CsrfField />
          <StepFields step={step} />
          <PageChangeDialogBody>
            {callout === undefined ? null : <FixCalloutView callout={callout} />}
            <DialogText>{first}</DialogText>
            <DialogText>{second}</DialogText>
            <SelectedField
              error={fieldError}
              hint={NAME_HINT}
              label="Název vydání"
              name="name"
              value={name ?? issue.name}
            />
          </PageChangeDialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{ href: stepBackHref(issue, returnTo, filter), label: 'Zrušit' }}
              label={RENAME_CONFIRM_LABEL}
              pendingLabel={RENAME_PENDING_LABEL}
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}

/**
 * `12w`: red, with the name in the title, because from the overview the row is not in sight
 * under the dialog. Focus starts on the way back, as in `12g`.
 */
function RemoveIssueDialog(handle: Handle<{ step: IssueStepDialogView }>) {
  return () => {
    let { step } = handle.props
    let { callout, filter, hasRegistry = false, issue, returnTo } = step
    let paragraphs = removeDialogText(issueState(issue), hasRegistry, issue.missing.issue !== null)
    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{removeDialogTitle(issue.name)}</DialogTitle>
        <PageChangeDialogBody>
          {callout === undefined ? null : <FixCalloutView callout={callout} />}
          {paragraphs.map((paragraph) => (
            <DialogText>{paragraph}</DialogText>
          ))}
        </PageChangeDialogBody>
        <DialogActionsForm
          action={routes.issues.remove.href({ name: issue.name })}
          {...returnMark(stepBackHref(issue, returnTo, filter))}
        >
          <StepFields step={step} />
          <ButtonLink
            autofocus
            href={stepBackHref(issue, returnTo, filter)}
            size="sm"
            variant="ghost"
          >
            Zrušit
          </ButtonLink>
          <Button size="sm" tone="danger" type="submit">
            {REMOVE_CONFIRM_LABEL}
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}
