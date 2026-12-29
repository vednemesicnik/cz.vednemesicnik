import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Talking to an Apps Script primitive that writes.
 *
 * The kit's `createMembershipCheck()` puts the shared
 * secret in the body and lets the script compare it. That is adequate there: the worst a
 * replayed request can do is ask the same yes/no question again.
 *
 * It is not adequate for the primitives that **write**. A replayed request files a second
 * PDF or sends a second invoice, and a secret that travels in every request is a secret
 * that anything logging a request body has captured. So these sign instead:
 *
 *     { timestamp, payload, signature }
 *     signature = HMAC-SHA256(secret, `${timestamp}.${payload}`), lower-case hex
 *
 * `payload` is the request serialised **once**, and the signature covers that exact
 * string. It is deliberately not an object the far end re-serialises: JSON key order
 * would then have to agree between Node and Apps Script for a signature to verify, and
 * nothing guarantees it does. Verified on the other side by `Toolkit.verifySignature`.
 *
 * ## Retrying safely
 *
 * A retry is not free: these primitives write. `postSigned` stamps a **fresh timestamp per
 * attempt**, so a retry is a different signature and the far end cannot recognise it as
 * the same attempt — which is why every write carries an `idempotencyKey` in its payload
 * instead. The key is the caller's and must survive the retry; the scripts remember the
 * first result against it and hand it back rather than writing again.
 *
 * That property is what lets `postSigned` retry a transport failure **by itself**, which
 * it does once. Without the key it could not: a lost answer to a render that in fact
 * succeeded would file the document twice.
 *
 * ## The failure vocabulary
 *
 * Every call answers `GasResult`, never throws, and marks each failure `retryable` or
 * not — the same distinction `AuthorizationDecision` draws, and for the same reason. A
 * timeout is "don't know" and trying again is right; `unauthorized` is a settled answer
 * that will keep being the same answer until somebody fixes the configuration, and
 * retrying it just burns quota.
 */

export type GasFailure = {
  error: string
  /** A human-readable Czech sentence for the person at the screen. */
  message: string
  ok: false
  retryable: boolean
}

export type GasResult<T> = ({ ok: true } & T) | GasFailure

export type SignedEndpoint = {
  /** Zero in tests, so a retry does not buy the suite a wait it learns nothing from. */
  retryDelayMs?: number
  secret: string
  timeoutMs?: number
  url: string
}

/** Errors the scripts answer with that will not fix themselves by being retried. */
const SETTLED_ERRORS = new Set([
  'invalid_request',
  'not_found',
  'stale_timestamp',
  // Retrying the same rows produces the same refusal; what fixes it is a smaller year or
  // a bigger ceiling, and neither happens between two attempts.
  'too_many_rows',
  'unauthorized',
])

const MESSAGES: Record<string, string> = {
  drive_unavailable: 'Doklad se teď nepodařilo uložit na Disk. Zkuste to prosím za chvíli znovu.',
  gmail_unavailable: 'Doručenky se teď nepodařilo načíst. Zkuste to prosím za chvíli znovu.',
  // From SCRIPT__Sheets__Accounting_Export. Nobody is at a screen when this one fails —
  // it is a background export — but the sentence still ends up in a log line somebody
  // reads, and "Služba Google hlásí chybu" would send them to the wrong service.
  sheets_unavailable: 'Účetní přehled se teď nepodařilo zapsat. Zkuste to prosím za chvíli znovu.',
  too_many_rows: 'Účetní přehled je na jeden rok příliš velký. Nahlaste to prosím jako chybu.',
  invalid_request: 'Požadavek byl odmítnut jako neplatný. Nahlaste to prosím jako chybu.',
  not_found: 'Soubor už na Disku není. Doklad je potřeba vygenerovat znovu.',
  server_error: 'Služba Google hlásí chybu. Zkuste to prosím za chvíli znovu.',
  // From SCRIPT__Mail__Send's contract. Without these the fallback reports a rejected
  // request as "Služba Google hlásí chybu", which sends somebody looking at Google when
  // the problem is the message this app built.
  attachment_too_large: 'Příloha je příliš velká. Doklad se nepodařilo odeslat.',
  invalid_recipient: 'E‑mailová adresa příjemce není platná. Opravte ji prosím u zákazníka.',
  missing_fields: 'Zpráva nemá všechny povinné údaje. Nahlaste to prosím jako chybu.',
  too_many_recipients: 'Příjemců je příliš mnoho. Nahlaste to prosím jako chybu.',
  stale_timestamp: 'Hodiny serveru se rozešly s Googlem. Nahlaste to prosím jako chybu.',
  unauthorized: 'Google odmítl přístup. Nahlaste to prosím jako chybu.',
  unreachable: 'Služba Google teď není dostupná. Zkuste to prosím za chvíli znovu.',
}

export function gasFailure(error: string): GasFailure {
  return {
    error,
    message: MESSAGES[error] ?? MESSAGES['server_error']!,
    ok: false,
    // Anything unrecognised is treated as transient. Getting this backwards in the
    // cautious direction costs one wasted retry; the other way round it turns a blip
    // into a permanent refusal.
    retryable: !SETTLED_ERRORS.has(error),
  }
}

export function signPayload(secret: string, timestamp: number, payload: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex')
}

/**
 * Whether two hex signatures match, without leaking where they first differ.
 *
 * Only used by the tests and by anything that ever verifies a signature on this side —
 * the app is the signing end, so nothing in the request path calls it. It lives here so
 * that there is one implementation to be right about.
 */
export function signaturesMatch(left: string, right: string): boolean {
  if (left.length !== right.length) return false
  return timingSafeEqual(Buffer.from(left), Buffer.from(right))
}

/**
 * Two attempts, not more.
 *
 * Posting to `/exec` was observed answering HTTP 404 roughly twice in fourteen calls
 * against a deployment that was demonstrably working — the same request repeated by hand
 * succeeded. No cause was found: it is not the payload size (400 kB is fine) and it is
 * not how long the script runs, because the failing render succeeded on the next try.
 *
 * So this is a pragmatic answer to an unexplained blip rather than a fix for a known
 * bug. One retry takes an observed ~14% failure rate to about 2%; a second would buy
 * another order of magnitude and cost somebody at a screen a third render's worth of
 * waiting on a request that was doomed anyway. A render is 4–11 seconds.
 */
const MAX_ATTEMPTS = 2

/** Long enough for a blip to pass, short enough not to be felt on top of a render. */
const DEFAULT_RETRY_DELAY_MS = 400

function delay(ms: number): Promise<void> {
  return ms <= 0 ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * POSTs the envelope and reads the answer, following Apps Script's redirect by hand.
 *
 * `/exec` answers a POST with a 302 to `script.googleusercontent.com`, where the output
 * actually lives. `redirect: 'follow'` would do that walk itself, and per the fetch spec
 * it turns the POST into a GET and drops the body — which is right here, because the
 * script has already run by the time the redirect is issued and the second hop only
 * collects what it produced.
 *
 * It is done by hand anyway. Every 404 in the trials above came out of the automatic
 * walk, and the same two hops driven from here answered 200 every time. That is not
 * proof of a cause, but each hop is now visible in the log line, so the next occurrence
 * says which one failed instead of collapsing into a single status.
 */
async function postThroughRedirect(
  endpoint: SignedEndpoint,
  envelope: unknown,
  signal: AbortSignal,
): Promise<Response> {
  let response = await fetch(endpoint.url, {
    body: JSON.stringify(envelope),
    // Apps Script reads `e.postData.contents` whatever the type; text/plain avoids the
    // CORS preflight that some deployments reject outright.
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    method: 'POST',
    redirect: 'manual',
    signal,
  })

  let location =
    response.status >= 300 && response.status < 400 ? response.headers.get('location') : null
  if (location === null) return response

  // A GET of the output. Following further redirects here is safe: there is no body to
  // lose and nothing is written by reading.
  return fetch(location, { redirect: 'follow', signal })
}

/** One attempt: fresh timestamp, fresh signature, one answer. */
async function attemptSigned<T>(endpoint: SignedEndpoint, payload: string): Promise<GasResult<T>> {
  let timestamp = Math.floor(Date.now() / 1000)

  let envelope = {
    payload,
    signature: signPayload(endpoint.secret, timestamp, payload),
    timestamp,
  }

  let response: Response
  try {
    response = await postThroughRedirect(
      endpoint,
      envelope,
      // Generous next to the auth check's 5 s: this one renders a PDF or sends mail, and
      // a cold start alone costs 2–4 s. One signal covers both hops, so the bound is on
      // the whole exchange rather than on each half of it.
      AbortSignal.timeout(endpoint.timeoutMs ?? 30_000),
    )
  } catch {
    // Timeout, DNS failure, connection refused — never reached, so always worth retrying.
    return gasFailure('unreachable')
  }

  if (!response.ok) {
    console.error(`[gas] ${endpoint.url} answered HTTP ${response.status}`)
    return gasFailure('unreachable')
  }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    // Apps Script serves an HTML error page when a deployment is broken or the URL is
    // wrong, so a non-JSON body is a real and fairly common failure rather than a freak.
    console.error(`[gas] ${endpoint.url} answered something that is not JSON`)
    return gasFailure('unreachable')
  }

  let payloadBody = body as { error?: string; ok?: boolean }

  if (payloadBody.ok !== true) {
    let error = typeof payloadBody.error === 'string' ? payloadBody.error : 'server_error'
    console.error(`[gas] ${endpoint.url} refused the request: ${error}`)
    return gasFailure(error)
  }

  return payloadBody as { ok: true } & T
}

/**
 * Signs `request`, posts it, and unwraps the answer — retrying a transport blip.
 *
 * The scripts always reply HTTP 200 — `ContentService` cannot set a status code — so a
 * non-200 means the request never reached the script at all, and `ok` in the body is the
 * only real signal.
 *
 * `payload` is serialised once, outside the loop, so every attempt carries byte-identical
 * bytes and therefore the same `idempotencyKey`. That is what makes retrying a **write**
 * safe: the signature differs each time, the far end cannot tell two attempts apart from
 * the envelope, and the key inside the payload is the thing that stops a second document
 * being filed. A settled refusal — `unauthorized`, `not_found` — is returned at once,
 * because trying again would only burn quota on an answer that will not change.
 *
 * @param endpoint `null` for a service without an address, which only a development app has
 *   (`gasEndpoint()`): it answers as one that cannot be reached.
 */
export async function postSigned<T>(
  endpoint: SignedEndpoint | null,
  request: unknown,
): Promise<GasResult<T>> {
  if (endpoint === null) return gasFailure('unreachable')

  let payload = JSON.stringify(request)
  let failure = gasFailure('unreachable')

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 1) await delay(endpoint.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS)

    let result = await attemptSigned<T>(endpoint, payload)
    if (result.ok || !result.retryable) return result

    failure = result
  }

  return failure
}
