import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'
import { ActionMenuGroup } from '@vednemesicnik/ui/public/action-menu-group/component.tsx'
import { ActionMenu, type ActionMenuItem } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'

import type { Task } from '../../data/tasks.server.ts'
import { canMove, type TaskMove } from '../../domain/task-moves.ts'
import { routes } from '../../routes.ts'
import { MoveForm } from './move-form.tsx'
import { VERSION_FIELD } from './public/task-form-fields.ts'

export type TaskActionsProps = {
  boardKey: string
  /** An administrator deletes a task, which closes the menu behind a line (`13e`). */
  canDelete: boolean
  personId: string
  task: Task
}

/* `.acts`: what changes the state first, then _Upravit_ and `⋯`, which a phone wraps under it
   together (`13f`). */
const actionsStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '8px' })

/**
 * What a member of an open board can do with the task, by its state and by whether they have it
 * (the table at `13b`): the next step as the main button. A question before a move is a link to its
 * dialog, loaded whole (`data-rmx-document`).
 */
export function TaskActions(handle: Handle<TaskActionsProps>) {
  return () => {
    let { boardKey, canDelete, personId, task } = handle.props
    let { state, version } = task
    let address = { key: boardKey, number: String(task.number) }
    let isSolver = task.solvers.some(({ id }) => id === personId)
    let can = (move: TaskMove) => canMove(move, state, isSolver)

    let menu: ActionMenuItem[] = []
    if (can('backlog')) {
      let label = 'Vrátit do zásobníku'
      menu.push(
        task.solvers.length === 0
          ? {
              action: routes.tasks.backlog.href(address),
              csrfToken: getCsrfToken(getContext()),
              fields: { [VERSION_FIELD]: String(version) },
              label,
            }
          : {
              href: routes.tasks.askBacklog.href(address),
              isDocument: true,
              isSameTab: true,
              label,
            },
      )
    }
    if (can('cancel')) {
      menu.push({
        href: routes.tasks.askCancel.href(address),
        isDocument: true,
        isSameTab: true,
        label: 'Zrušit úkol',
      })
    }
    if (canDelete) {
      if (menu.length > 0) menu.push({ isSeparator: true })
      menu.push({
        href: routes.tasks.askDelete.href(address),
        isDocument: true,
        isSameTab: true,
        label: 'Smazat úkol',
        tone: 'danger',
      })
    }
    let menuLabel = 'Další akce úkolu'

    return (
      <div mix={actionsStyle}>
        {can('take') ? (
          <MoveForm action={routes.tasks.take.href(address)} key="take">
            Vezmu si to
          </MoveForm>
        ) : null}
        {can('start') ? (
          <MoveForm action={routes.tasks.start.href(address)} key="start" version={version}>
            Začít
          </MoveForm>
        ) : null}
        {can('finish') ? (
          <ButtonLink data-rmx-document href={routes.tasks.askFinish.href(address)} key="finish">
            Hotovo
          </ButtonLink>
        ) : null}
        {can('ready') ? (
          <MoveForm
            action={routes.tasks.ready.href(address)}
            key="ready"
            variant="outline"
            version={version}
          >
            Do sloupce K řešení
          </MoveForm>
        ) : null}
        {can('stop') ? (
          <MoveForm
            action={routes.tasks.stop.href(address)}
            key="stop"
            variant="outline"
            version={version}
          >
            Přestat
          </MoveForm>
        ) : null}
        {can('reopen') ? (
          <MoveForm
            action={routes.tasks.reopen.href(address)}
            key="reopen"
            variant="outline"
            version={version}
          >
            Znovu otevřít
          </MoveForm>
        ) : null}
        {can('restore') ? (
          <MoveForm
            action={routes.tasks.restore.href(address)}
            key="restore"
            variant="outline"
            version={version}
          >
            Obnovit
          </MoveForm>
        ) : null}
        {state === 'cancelled' ? (
          <ActionMenu items={menu} key="menu" label={menuLabel} size="md" />
        ) : (
          <ActionMenuGroup key="rest">
            <ButtonLink href={routes.tasks.edit.href(address)} variant="outline">
              Upravit
            </ButtonLink>
            <ActionMenu items={menu} label={menuLabel} opensFrom="group" size="md" />
          </ActionMenuGroup>
        )}
      </div>
    )
  }
}
