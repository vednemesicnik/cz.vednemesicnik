import { routes } from '../../../routes.ts'
import type { ListedState } from './request-status.tsx'

/**
 * The address of one tab of the requests' list (`20b`), where a request of that state is listed.
 *
 * @param state The tab: _Čeká_ is the list's own address, the others name their state.
 * @returns The path with `?state=` for _Založeno_ and _Zamítnuto_, without it for _Čeká_.
 */
export function listHref(state: ListedState): string {
  return state === 'waiting'
    ? routes.admin.requests.index.href()
    : `${routes.admin.requests.index.href()}?${new URLSearchParams({ state })}`
}
