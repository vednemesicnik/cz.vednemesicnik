import type { Handle } from 'remix/component'
import { CopyLinkHeader } from '@vednemesicnik/ui/public/copy-link-header/component.tsx'

import type { RequestKind } from '../../domain/request-kinds.ts'

export type QueueHeaderProps = {
  kind: RequestKind
  /** Žádosti's own address, without a slash at its end. */
  origin: string
}

/**
 * The header of a kind's queue: its name and the link to its public form, which whoever decides
 * the kind sends to a person who asks (`24a`). Drawn with every filter, and when nothing waits.
 */
export function QueueHeader(handle: Handle<QueueHeaderProps>) {
  return () => {
    let { kind, origin } = handle.props
    let url = origin + kind.formPath
    return (
      <CopyLinkHeader
        label="Kopírovat odkaz na formulář"
        shareAbout="odkaz na formulář"
        shareText={`${kind.shareSentence} ${url}`}
        title={kind.queueLabel}
        url={url}
      />
    )
  }
}
