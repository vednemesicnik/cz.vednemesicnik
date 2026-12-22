import {
  checkSheetFile,
  missingSheetMessage,
  readSheet,
  type SheetCheck,
  type SheetKind,
} from '../../domain/public/roster-sheets.ts'
import { now } from '../../domain/time.ts'
import type { Person } from '../../middleware/auth.server.ts'
import { Toasts } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import type { ToastMessage } from '../../ui/toast/component.tsx'
import { editorAction } from '../issues/editor-action.ts'
import { driveView, type PageContext, REFUSED } from '../issues/render.tsx'
import { ImportPage, type ImportView } from './import-page.tsx'
import { administratorsOnly, editorOf, roleLost, rosterOf } from './page-context.ts'
import type { SheetErrors } from './public/import-form.tsx'

async function renderImport(
  context: PageContext,
  person: Person,
  view: ImportView,
  init?: ResponseInit,
): Promise<Response> {
  return context.render(
    <ImportPage
      driveAccount={await driveView(context)}
      person={person}
      toasts={context.get(Toasts) as readonly ToastMessage[]}
      view={view}
    />,
    init,
  )
}

/** The rows of a sent file, or why it cannot be read. A field left empty sends a nameless file. */
async function readSent(form: FormData, kind: SheetKind): Promise<SheetCheck> {
  let file = form.get(kind)
  if (!(file instanceof File) || file.name === '') {
    return { message: missingSheetMessage(kind), ok: false }
  }
  let refusal = checkSheetFile(kind, file)
  if (refusal !== null) return { message: refusal, ok: false }
  return readSheet(kind, new Uint8Array(await file.arrayBuffer()))
}

export const askImportAction = editorAction(routes.newsroom.askImport, async (context) => {
  let editor = context.auth.identity
  if (!editor.isAdmin) return administratorsOnly()
  return renderImport(context, editor, {
    errors: {},
    hasRemovals: await rosterOf(context).hasRemovals(),
    kind: 'form',
  })
})

/* Everybody, or nobody: until both files can be read, neither is imported. */
export const importAction = editorAction(routes.newsroom.import, async (context) => {
  let editor = context.auth.identity
  if (!editor.isAdmin) return roleLost(context)
  let form = context.get(FormData)
  let contacts = await readSent(form, 'contacts')
  let roles = await readSent(form, 'roles')
  if (!contacts.ok || !roles.ok) {
    let errors: SheetErrors = {}
    if (!contacts.ok) errors.contacts = contacts.message
    if (!roles.ok) errors.roles = roles.message
    let hasRemovals = await rosterOf(context).hasRemovals()
    return renderImport(context, editor, { errors, hasRemovals, kind: 'form' }, { status: REFUSED })
  }
  let outcome = await rosterOf(context).importSheets({
    at: now(),
    by: editorOf(editor),
    contacts: contacts.rows,
    roles: roles.rows,
  })
  return renderImport(context, editor, { kind: 'done', outcome })
})
