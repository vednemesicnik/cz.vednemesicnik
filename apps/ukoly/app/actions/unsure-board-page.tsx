import type { Handle, RemixNode } from 'remix/component'

import type { Board } from '../data/boards.server.ts'
import type { SignedInPerson } from '../middleware/auth.server.ts'
import { Layout } from '../ui/layout/component.tsx'
import { MembershipUnsure } from '../ui/membership-unsure/component.tsx'
import { Document } from './document.tsx'

export type UnsureBoardPageProps = {
  /** The person's own boards that could be checked, for the panel. */
  boards: readonly Board[]
  person: SignedInPerson
  retryHref: string
  /** The form the person sent and the app did not save, and its text for them to copy. */
  unsaved?: { form: FormData; text: RemixNode }
}

/**
 * The page at a board's address while the person's membership cannot be checked (`10c`): the panel
 * and the strip, with no heading and only the app's name in the title, since a board's name is not
 * told before the person is known to be allowed it.
 */
export function UnsureBoardPage(handle: Handle<UnsureBoardPageProps>) {
  return () => {
    let { boards, person, retryHref, unsaved } = handle.props
    return (
      <Document>
        <Layout boards={boards} person={person} title="Úkoly">
          {unsaved === undefined ? (
            <MembershipUnsure about="board" retryHref={retryHref} />
          ) : (
            <div autofocus tabIndex={-1}>
              <MembershipUnsure about="board" retryHref={retryHref} sent={unsaved.form}>
                {unsaved.text}
              </MembershipUnsure>
            </div>
          )}
        </Layout>
      </Document>
    )
  }
}
