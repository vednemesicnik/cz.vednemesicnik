import { routes } from '../../../routes.ts'
import { editorAction } from '../../issues/editor-action.ts'
import { administratorsOnly } from '../page-context.ts'
import { renderRoles } from './render-roles.tsx'

export const showRolesAction = editorAction(routes.newsroom.roles.index, (context) => {
  let editor = context.auth.identity
  return editor.isAdmin ? renderRoles(context, editor) : administratorsOnly()
})
