import type { Handle } from 'remix/component'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

export type NoBoardProps = {
  /** Without the `@`: the domain administrator's address is `admin@` on it. */
  domain: string
}

/** The person is in no group that has a board (`10b`), and whom to write to about it. */
export function NoBoard(handle: Handle<NoBoardProps>) {
  return () => {
    let admin = `admin@${handle.props.domain}`
    return (
      <EmptyState>
        <EmptyStateTitle>Nemáte žádnou nástěnku</EmptyStateTitle>
        <EmptyStateText>
          {tied`Nejste v žádné skupině, která tu má nástěnku. O přidání do skupiny požádejte správce domény na adrese `}
          <Link href={`mailto:${admin}`}>{admin}</Link>.
        </EmptyStateText>
      </EmptyState>
    )
  }
}
