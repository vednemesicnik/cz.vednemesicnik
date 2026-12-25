import {
  firstSegmentOf,
  firstSegments,
  segmentsOf,
} from '@vednemesicnik/server-kit/middleware/path-scope.ts'
import type { Middleware } from 'remix/router'

import { routes } from '../routes.ts'

/*
 * The API's paths, the status API (`30b`) and Portál's question, read their body themselves,
 * capped at 4 KiB before a byte past it is read.
 * A middleware that reads a form body for every path, `formData()` with its own far larger limit,
 * would read an API call's first, so it runs everywhere but there. The API's paths are those of
 * the group `routes.api`, known by their first segment decoded, as `withSession` knows the
 * public forms.
 */

const API_SEGMENTS = new Set(firstSegments(routes.api))

/** Whether the path is one of the API's, `/%61pi/…` as `/api/…`. */
export function isApiPath(pathname: string): boolean {
  return API_SEGMENTS.has(firstSegmentOf(pathname))
}

const UPLOAD_SEGMENTS = segmentsOf(routes.form.membership.submit.href())

/**
 * Whether the path is the signed declaration's (`10t`), whose action reads the body itself, under
 * its own limit and only for a browser with an application to send.
 */
function isUploadPath(pathname: string): boolean {
  let segments = segmentsOf(pathname)
  return (
    segments.length === UPLOAD_SEGMENTS.length &&
    segments.every((segment, index) => segment === UPLOAD_SEGMENTS[index])
  )
}

/** Runs `middleware`, which reads a form body, everywhere but where the action reads its own. */
export function outsideOwnBodies<T extends Middleware<any>>(middleware: T): T {
  let scoped: Middleware<any> = (context, next) => {
    let { pathname } = context.url
    return isApiPath(pathname) || isUploadPath(pathname) ? next() : middleware(context, next)
  }
  return scoped as T
}
