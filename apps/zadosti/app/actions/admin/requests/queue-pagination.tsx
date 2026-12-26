import type { Handle } from 'remix/component'
import { MarkedInView } from '@vednemesicnik/ui/public/marked-in-view/component.tsx'
import { Pagination } from '@vednemesicnik/ui/public/pagination/component.tsx'

import { listHref } from './list-href.ts'
import type { QueuePage } from './queue-page.ts'

/**
 * The page numbers right under the last row of a queue (`24c`), nothing with a single page, and what
 * keeps the row of the request a person came back from in sight.
 */
export function QueuePagination(
  handle: Handle<{ kind: string; queue: Pick<QueuePage<unknown>, 'pages' | 'view'> }>,
) {
  return () => {
    let { kind, queue } = handle.props
    let { page, state } = queue.view
    return (
      <>
        <Pagination
          current={page}
          hrefOf={(number) => listHref({ kind, page: number, state })}
          pages={queue.pages}
          size="sm"
        />
        <MarkedInView />
      </>
    )
  }
}
