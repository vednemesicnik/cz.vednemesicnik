import { type Environment, isProduction } from '../environment.ts'
import { type AloneApp, listenPort, serveAlone } from './serve-alone.server.ts'

/*
 * `pnpm app:fake`: an app on its fakes and a database in memory, with its controls at `/_fake`.
 * It listens on 127.0.0.1 alone, because the controls sign anybody in, and on a port of its own
 * so that it runs beside `app:dev`.
 */

type FakeAddress = {
  hostname: string
  /** The app's origin, so that CSRF and every address the pages print name this server. */
  origin: string
  port: number
}

/** Ends the process when the fake would run as production; an unset `NODE_ENV` is production too. */
export function refuseProduction(environment: Environment): void {
  if (!isProduction(environment)) return
  console.error('pnpm app:fake never runs as production: set NODE_ENV=development.')
  process.exit(1)
}

/** Where an app's fake listens: 127.0.0.1, on `PORT` or the fake's own port. */
export function fakeAddress(environment: Environment, defaultPort: number): FakeAddress {
  let hostname = '127.0.0.1'
  let port = listenPort(environment, defaultPort)
  return { hostname, origin: `http://${hostname}:${port}`, port }
}

/**
 * Wraps the fake's handler: an error is a 500 with its stack in the log, except a request the
 * browser gave up on, whose abort is no error.
 *
 * @param afterRequest Runs after every request, its error included (Publikace prints the mail).
 */
export function fakeHandler(
  fetch: AloneApp['fetch'],
  afterRequest: () => void = () => {},
): AloneApp['fetch'] {
  return async (request) => {
    try {
      return await fetch(request)
    } catch (error) {
      if (!(request.signal.aborted && error === request.signal.reason)) console.error(error)
      return new Response('Internal Server Error', { status: 500 })
    } finally {
      afterRequest()
    }
  }
}

/**
 * Serves an app's fake until SIGINT or SIGTERM and prints its address; the app prints its pages
 * below it.
 *
 * @param afterRequest Runs after every request, as {@link fakeHandler} says.
 */
export async function serveFake(
  app: AloneApp,
  address: FakeAddress,
  afterRequest?: () => void,
): Promise<void> {
  await serveAlone(
    { close: () => app.close(), fetch: fakeHandler((request) => app.fetch(request), afterRequest) },
    { hostname: address.hostname, port: address.port },
  )
  console.log(`Fake app on ${address.origin}`)
}
