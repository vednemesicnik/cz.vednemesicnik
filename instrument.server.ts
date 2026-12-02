// Server-side Sentry init, loaded via --import before the app so init runs before
// any request. Reads SENTRY_DSN from process.env directly (it runs ahead of the
// app's env validation); unset → SDK stays inert.

import * as Sentry from '@sentry/react-router'

import { scrubSentryEvent } from './apps/web/app/utils/sentry/scrub-sentry-event.ts'

// Gate on the DSN: calling Sentry.init at all registers OpenTelemetry module
// hooks (and emits a Node deprecation warning), so skip it entirely when unset to
// keep the SDK fully inert with zero side effects for local development.
if (process.env.SENTRY_DSN) {
  Sentry.init({
    beforeSend: scrubSentryEvent,
    // The SDK collects all of these by default: no IP or user, no cookies, no query
    // strings (sign-in links carry tokens), no bodies (a sign-in POST carries the
    // typed password).
    dataCollection: {
      cookies: false,
      httpBodies: [],
      urlQueryParams: false,
      userInfo: false,
    },
    dsn: process.env.SENTRY_DSN,
    // Publikace shares the process and the project; its reporter tags `app: publikace`.
    initialScope: { tags: { app: 'web' } },
    tracesSampleRate: 0, // error capture only, no performance tracing
  })
}
