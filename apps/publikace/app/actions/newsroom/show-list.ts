import { routes } from '../../routes.ts'
import { editorAction } from '../issues/editor-action.ts'
import { renderList } from './render-list.tsx'

export const showListAction = editorAction(routes.newsroom.index, (context) =>
  renderList(context, context.auth.identity),
)
