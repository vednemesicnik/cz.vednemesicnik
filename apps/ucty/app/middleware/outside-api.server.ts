import type { Middleware } from 'remix/router'

import { routes } from '../routes.ts'
import { firstSegments } from './admin-only.server.ts'

/*
 * The status API (`30b`) reads its body itself, capped at 4 KiB before a byte past it is read.
 * A middleware that reads a form body for every path, `formData()` with its own far larger limit,
 * would read an API call's first, so it runs everywhere but there. The API's paths are those of
 * the group `routes.api`, known by their first segment, as `onlyForAdmin` knows the
 * administrators'.
 */

const API_SEGMENTS = new Set(firstSegments(routes.api))

/**
 * Whether the path is one of the status API's. The segment is compared decoded, because the
 * router decodes a path before it matches: `/%61pi/…` reaches the API as `/api/…` does.
 */
export function isApiPath(pathname: string): boolean {
  let segment = pathname.split('/')[1] ?? ''
  try {
    segment = decodeURIComponent(segment)
  } catch {
    /* A malformed escape matches no route, so the raw text is as good as any. */
  }
  return API_SEGMENTS.has(segment)
}

/** Runs `middleware` everywhere but the status API's paths. */
export function outsideApi<T extends Middleware<any>>(middleware: T): T {
  let scoped: Middleware<any> = (context, next) =>
    isApiPath(context.url.pathname) ? next() : middleware(context, next)
  return scoped as T
}
