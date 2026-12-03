import * as Sentry from '@sentry/react-router'

import type { ReportError } from './start-app.ts'

type Capture = (
  error: unknown,
  hint: { tags: Record<string, string> },
) => unknown

/**
 * An app's errors in the web's Sentry project, through the client `instrument.server.ts`
 * initialised and its scrubber. Tagged with the app's folder (`app: publikace`, `app: ucty`) over
 * the web's `app: web`, with the area the app names, and with the tag and commit of the running
 * build when the image has them, so that a report says which version it happened in. Without
 * `SENTRY_DSN` the client is inert and this sends nothing.
 *
 * @param options.app The app's folder under apps/, its `app` tag.
 * @param options.capture Sentry's `captureException`; a test hands its own.
 * @param options.commit `<PREFIX>COMMIT`, the short commit the deploy built.
 * @param options.version `<PREFIX>VERSION`, the tag it runs, `publikace-v1.1.1`.
 */
export function createAppErrorReporter({
  app,
  capture = Sentry.captureException,
  commit,
  version,
}: {
  app: string
  capture?: Capture
  commit?: string
  version?: string
}): ReportError {
  const build: Record<string, string> = {}
  if (commit) build.commit = commit
  if (version) build.version = version

  return (error, area) => {
    capture(error instanceof Error ? error : new Error(String(error)), {
      tags: { app, area, ...build },
    })
  }
}
