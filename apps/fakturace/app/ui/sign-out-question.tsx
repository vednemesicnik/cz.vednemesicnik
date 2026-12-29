import { css } from 'remix/component'

import { routes } from '../routes.ts'
import { Avatar } from './avatar/component.tsx'
import type { LayoutEditor } from './layout-editor.ts'
import type { Question } from './public/question.ts'

/** The identity, said a second time inside the question — signing out names who is leaving. */
const dialogAccountStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '9px',
  marginTop: '10px',
})

/**
 * The question leaving asks — words and no surface.
 *
 * The card draws it over whatever screen the panel was clicked on, and `/sign-out` draws the
 * same words as a page where no script runs (`10a`, 90 Adresy a routování). It has no trail above
 * it on that page: leaving belongs to no section, so a first crumb would name one and would
 * name the wrong one as often as not.
 */
export function signOutQuestion(editor: LayoutEditor): Question {
  return {
    children: (
      <>
        Vystavené faktury zůstávají uložené. Po přihlášení budete pokračovat tam, kde jste skončili.
        <div mix={dialogAccountStyle}>
          <Avatar name={editor.displayName} />
          <span>
            {editor.displayName} · {editor.email}
          </span>
        </div>
      </>
    ),
    closeLabel: 'Zůstat přihlášen',
    confirmLabel: 'Odhlásit se',
    post: routes.auth.signOut.href(),
    title: 'Odhlásit se z fakturace?',
  }
}
