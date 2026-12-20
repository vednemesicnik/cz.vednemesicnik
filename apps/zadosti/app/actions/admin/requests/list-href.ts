import { routes } from '../../../routes.ts'
import type { ListedState } from './request-status.tsx'

/**
 * The address of one tab of one kind's queue (`20b`, `20x`), where a request of that kind and
 * state is listed.
 *
 * @param list.kind The kind's ID, always named, so a link opens the same queue for everybody.
 * @param list.state The tab: _Čeká_ is the queue's own address, the others name their state.
 * @returns The path with `?kind=`, and `&state=` for _Založeno_ and _Zamítnuto_.
 */
export function listHref({ kind, state }: { kind: string; state: ListedState }): string {
  let query = new URLSearchParams({ kind })
  if (state !== 'waiting') query.set('state', state)
  return `${routes.admin.requests.index.href()}?${query}`
}
