import { RoutePattern } from 'remix/route-pattern'
import type { Middleware } from 'remix/router'

/*
 * What a middleware reads out of a path, which has to agree with the router: the router decodes a
 * path's segments before it matches, so `/%61pi/…` reaches the routes of `/api/…`.
 */

/**
 * The first segments of every route in a group of the route map. A route is
 * `{ method, pattern }`, whose pattern serializes its pathname without the leading `/`
 * (`admin/sign-in/google`); anything else in the group is a group of its own.
 */
export function firstSegments(tree: object): string[] {
  if ('pattern' in tree && tree.pattern instanceof RoutePattern) {
    return [tree.pattern.toJSON().pathname.split('/')[0] ?? '']
  }
  return Object.values(tree).flatMap(firstSegments)
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    /* A malformed escape matches no route, so the raw text is as good as any. */
    return segment
  }
}

/**
 * A path's segments, each decoded by itself as the router decodes it, so an escaped slash stays
 * inside its segment. The first one is empty, before the leading `/`.
 */
export function segmentsOf(pathname: string): string[] {
  return pathname.split('/').map(decodeSegment)
}

/** The first segment of a request's path, decoded as the router decodes it. */
export function firstSegmentOf(pathname: string): string {
  return segmentsOf(pathname)[1] ?? ''
}

/**
 * The path with one segment written as `…` and the others as they came. An empty segment holds
 * nothing to leave out.
 *
 * @param position Counted as `segmentsOf()` returns them, so `1` is the first segment.
 */
export function withoutSegment(pathname: string, position: number): string {
  return pathname
    .split('/')
    .map((segment, index) => (index === position && segment !== '' ? '…' : segment))
    .join('/')
}

/**
 * Runs `middleware` everywhere but the paths whose first segment is one of `segments`: for a
 * middleware that reads a form body, kept off an API that reads its own body under a smaller cap.
 */
export function outsideSegments<T extends Middleware<any>>(
  segments: Iterable<string>,
  middleware: T,
): T {
  let skipped = new Set(segments)
  let scoped: Middleware<any> = (context, next) =>
    skipped.has(firstSegmentOf(context.url.pathname)) ? next() : middleware(context, next)
  return scoped as T
}
