import {
  firstSegmentOf,
  firstSegments,
  outsideSegments,
} from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import type { Middleware } from 'remix/router'

import { routes } from '../routes.ts'

/*
 * The status API (`30b`) reads its body itself, capped at 4 KiB before a byte past it is read.
 * A middleware that reads a form body for every path, `formData()` with its own far larger limit,
 * would read an API call's first, so it runs everywhere but there. The API's paths are those of
 * the group `routes.api`, known by their first segment decoded, as `onlyForAdmin` knows the
 * administrators'.
 */

const API_SEGMENTS = new Set(firstSegments(routes.api))

/** Whether the path is one of the status API's, `/%61pi/…` as `/api/…`. */
export function isApiPath(pathname: string): boolean {
  return API_SEGMENTS.has(firstSegmentOf(pathname))
}

/** Runs `middleware` everywhere but the status API's paths. */
export function outsideApi<T extends Middleware<any>>(middleware: T): T {
  return outsideSegments(API_SEGMENTS, middleware)
}
