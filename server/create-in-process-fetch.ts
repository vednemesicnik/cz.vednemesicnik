import type { AppRoute } from './create-host-handler.ts'

/**
 * Creates the fetch the host hands its apps: a request for a host of an app in this process goes
 * to that app's handler as it is, and anything else goes out through `fallback`.
 *
 * Every app runs in this one process, and a call to an app's public address from the machine
 * would leave through Cloudflare, which refuses datacenter addresses (log 0170). Answered here,
 * the call keeps its public URL, so whatever the caller checks against that origin still holds.
 * An app's handler ignores the request's signal, so the call is raced against it and rejects with
 * its reason when it aborts, as `fetch` does.
 *
 * @param apps The apps this process serves; read at each call, since the apps are handed this
 *   fetch before the list of them exists.
 * @param fallback Where any other request goes; the global `fetch` by default.
 * @returns A function with `fetch`'s signature.
 */
export function createInProcessFetch(
  apps: () => readonly AppRoute[],
  fallback: typeof fetch = fetch,
): typeof fetch {
  return (input, init) => {
    const request = new Request(input, init)
    const { hostname } = new URL(request.url)
    const app = apps().find(({ hosts }) => hosts.has(hostname))
    if (!app) return fallback(request)

    const { signal } = request
    if (signal.aborted) return Promise.reject(signal.reason)

    return new Promise<Response>((resolve, reject) => {
      const abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      app
        .fetch(request)
        .then(resolve, reject)
        .finally(() => {
          signal.removeEventListener('abort', abort)
        })
    })
  }
}
