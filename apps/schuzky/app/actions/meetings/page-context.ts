import type { AppContext } from '../../router.ts'

/* What the page's helpers read of an action's context, loose as Settings' is. */
export type PageContext = { get(key: unknown): unknown; render: AppContext['render'] }
