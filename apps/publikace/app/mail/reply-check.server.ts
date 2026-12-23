import { readCappedText } from '@vednemesicnik/server-kit/capped-body.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'

import { type ReplyCheckEndpoint } from '../auth/environment.server.ts'
import { instant, type Json, list, record, text } from '../drive/strict-json.ts'

/**
 * The reply checker of the mailbox `publikace@`, `SCRIPT__Mail__Reply_Check`: the one place the
 * app learns from what came to it. It is asked about consent requests, each found by its sender and
 * the tag in its subject, and answers with the latest reply of each and the whole conversation.
 *
 * What it returns is somebody's mail. No error from here quotes any of it.
 */

/** One request the checker is asked about, under a `key` that names it in the answer. */
export type ReplyCheckItem = {
  /** The text that counts as an exact consent; the checker compares it with the reply. */
  expectedReply: string
  key: string
  sender: string
  subjectContains: string[]
  /** One of the prefixes the checker allows (`allowedSubjectPrefixes`). */
  subjectPrefix: string
  subjectTag: string
}

/** One message of a conversation. `body` is what the mail came with, HTML or a plain text. */
export type ConversationMessage = {
  body: string
  from: string
  id: string
  plainBody: string
  sentAt: Temporal.Instant
  subject: string
  to: string
}

export type CheckedReply = {
  /** The whole conversation, the request included, oldest first. */
  messages: ConversationMessage[]
  reply: { messageId: string; receivedAt: Temporal.Instant; text: string; threadId: string }
  state: 'other_reply' | 'reply_matches'
}

/** `failed` is a request the checker could not look up, which is never „no reply“ (log 0071). */
export type ReplyCheckResult = CheckedReply | { state: 'failed' } | { state: 'no_reply' }

export type ReplyCheckAnswer =
  | { ok: true; /** A result for every key asked about. */ results: Map<string, ReplyCheckResult> }
  | { error: string; ok: false }

export type ReplyCheck = {
  /** Never throws. `items` are at most a hundred, as many as the checker takes, each under its own key. */
  ask(items: readonly ReplyCheckItem[], signal: AbortSignal): Promise<ReplyCheckAnswer>
}

/**
 * The checker searches the mailbox once for each item and reads every thread with a reply, up to a
 * hundred of them, where the Mailer sends one message.
 */
const ANSWER_TIMEOUT_MS = 4 * 60_000

/** Whole conversations without their attachments; it bounds the memory an answer can take. */
const MAX_ANSWER_BYTES = 32 * 1024 * 1024
const TOO_LONG = 'the answer is too long'

/** The checker's own error codes; anything else it says stays out of the log. */
const ERROR_CODE = /^[a-z_]{1,40}$/

function conversationMessage(value: Json): ConversationMessage {
  return {
    body: text(value['body']),
    from: text(value['from']),
    id: text(value['id']),
    plainBody: text(value['plainBody']),
    sentAt: instant(value['date']),
    subject: text(value['subject']),
    to: text(value['to']),
  }
}

/** One item's result, `failed` for any the checker did not give in full. */
function resultOf(value: Json): ReplyCheckResult {
  let { state } = value
  if (state === 'no_reply') return { state }
  if (state !== 'other_reply' && state !== 'reply_matches') return { state: 'failed' }
  try {
    let messages = list(value['messages']).map(conversationMessage)
    let messageId = text(value['replyMessageId'])
    let threadId = text(value['threadId'])
    let reply = messages.find((message) => message.id === messageId)
    if (messageId === '' || threadId === '' || reply === undefined) return { state: 'failed' }
    return {
      messages,
      reply: { messageId, receivedAt: reply.sentAt, text: text(value['replyText']), threadId },
      state,
    }
  } catch {
    return { state: 'failed' }
  }
}

/**
 * The results by the keys asked about. A key the answer leaves out or gives twice is `failed`, and
 * one nobody asked about is dropped.
 */
function resultsOf(items: readonly ReplyCheckItem[], given: Json[]): Map<string, ReplyCheckResult> {
  let results = new Map<string, ReplyCheckResult>()
  for (let { key } of items) {
    let [own, ...others] = given.filter((value) => value['key'] === key)
    results.set(key, own === undefined || others.length > 0 ? { state: 'failed' } : resultOf(own))
  }
  return results
}

export function createReplyCheck(
  endpoint: ReplyCheckEndpoint,
  options: { fetch?: typeof globalThis.fetch; now?: () => Temporal.Instant } = {},
): ReplyCheck {
  let fetch = options.fetch ?? globalThis.fetch
  let now = options.now ?? Temporal.Now.instant

  /*
   * An answer too long is asked for again in halves, so that one conversation nobody could hold
   * keeps only its own item from being read, not everybody's.
   */
  async function ask(
    items: readonly ReplyCheckItem[],
    signal: AbortSignal,
  ): Promise<ReplyCheckAnswer> {
    let whole = await askOnce(items, signal)
    if (whole.ok || whole.error !== TOO_LONG || items.length < 2) return whole
    let middle = Math.ceil(items.length / 2)
    let results = new Map<string, ReplyCheckResult>()
    let isAnyRead = false
    for (let half of [items.slice(0, middle), items.slice(middle)]) {
      let answer = await ask(half, signal)
      if (answer.ok) isAnyRead = true
      for (let { key } of half) {
        results.set(key, (answer.ok ? answer.results.get(key) : undefined) ?? { state: 'failed' })
      }
    }
    return isAnyRead ? { ok: true, results } : whole
  }

  async function askOnce(
    items: readonly ReplyCheckItem[],
    signal: AbortSignal,
  ): Promise<ReplyCheckAnswer> {
    let payload = JSON.stringify({ items, op: 'check' })
    let timestamp = Math.floor(now().epochMilliseconds / 1000)
    let bounded = AbortSignal.any([signal, AbortSignal.timeout(ANSWER_TIMEOUT_MS)])
    let body: string | null
    try {
      let response = await fetch(endpoint.url, {
        body: JSON.stringify(signEnvelope(endpoint.secret, payload, timestamp)),
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        method: 'POST',
        /* A web app's /exec answers with a redirect to script.googleusercontent.com. */
        redirect: 'follow',
        signal: bounded,
      })
      if (!response.ok) {
        await response.body?.cancel()
        return { error: `HTTP ${response.status}`, ok: false }
      }
      body = await readCappedText(response, MAX_ANSWER_BYTES)
    } catch {
      return { error: bounded.aborted ? 'no answer in time' : 'unreachable', ok: false }
    }
    if (body === null) return { error: TOO_LONG, ok: false }

    try {
      let answer = record(JSON.parse(body))
      if (answer['ok'] !== true) {
        let code = answer['error']
        return {
          error: typeof code === 'string' && ERROR_CODE.test(code) ? code : 'unknown',
          ok: false,
        }
      }
      if (!Array.isArray(answer['results'])) throw new TypeError('expected results')
      return { ok: true, results: resultsOf(items, list(answer['results'])) }
    } catch {
      /* Without the error's own message: a parser quotes the text it stopped at. */
      return { error: 'the answer was cut short or not in the expected shape', ok: false }
    }
  }

  return { ask }
}

/** The checker of a deployment that lacks its variables: every question fails and names them. */
export function replyCheckUnavailable(missing: readonly string[]): ReplyCheck {
  return { ask: async () => ({ error: `${missing.join(', ')} not configured`, ok: false }) }
}
