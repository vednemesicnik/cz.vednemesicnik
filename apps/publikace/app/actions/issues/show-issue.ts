import { Session } from 'remix/session'

import { routes } from '../../routes.ts'
import { takeFolderGone } from './detail-marks.ts'
import { editorAction } from './editor-action.ts'
import { notFound } from './not-found.ts'
import { renderDetail } from './render-detail.tsx'
import { issuesOf } from './render.tsx'

export const showIssueAction = editorAction(routes.issues.show, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null) return notFound()

  /* No Drive call before the page: the folders on record as missing and the approved
     texts are asked once it stands, by `checkMarkedFolders` (`12j`) and
     `checkDocRevisions` (`12q`). Only this page asks, never one with a dialog over it. */
  return renderDetail(context, issue, {
    isFolderGone: takeFolderGone(context.get(Session), issue.name),
    isShown: true,
  })
})
