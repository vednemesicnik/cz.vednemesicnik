import { newKey } from '@vednemesicnik/server-kit/key.server.ts'

import type {
  CheckedReply,
  ConversationMessage,
  ReplyCheck,
  ReplyCheckItem,
  ReplyCheckResult,
} from './reply-check.server.ts'

/**
 * The mailbox `publikace@` as the suite and the fake app see it: a reply put into it is what the
 * checker finds from then on, as in a mailbox nobody deletes from.
 */
export type FakeReplyCheck = ReplyCheck & {
  /** The items of each question, in order. */
  asked: ReplyCheckItem[][]
  /** Every question from now on fails with the error, until `null`. */
  fail(error: string | null): void
  /** Called with each question before it is answered, to change something under it. */
  onAsk(listener: () => void): void
  /**
   * Puts a reply of this text under the key, the latest one of its conversation. `html` is the
   * reply's own HTML body; a reply without one is a plain text.
   */
  reply(
    key: string,
    text: string,
    details?: { at?: Temporal.Instant; html?: string; messageId?: string },
  ): CheckedReply
  /** What the checker says of the key instead of _no reply_. */
  say(key: string, result: ReplyCheckResult): void
}

const MAILBOX = 'publikace@vednemesicnik.test'

export function createFakeReplyCheck(now = () => Temporal.Now.instant()): FakeReplyCheck {
  let asked: ReplyCheckItem[][] = []
  let error: string | null = null
  let listeners: (() => void)[] = []
  let results = new Map<string, ReplyCheckResult>()
  /* The provider's address is known only to the question, so it is filled in with the answer. */
  let addressed = (result: ReplyCheckResult, item: ReplyCheckItem): ReplyCheckResult => {
    if (!('reply' in result)) return result
    let subject = `${item.subjectPrefix} ${item.subjectContains.join(' ')} [${item.subjectTag}]`
    let messages = result.messages.map((message, index): ConversationMessage =>
      index === 0
        ? { ...message, subject, to: item.sender }
        : { ...message, from: item.sender, subject: `Re: ${subject}` },
    )
    return { ...result, messages }
  }

  return {
    async ask(items) {
      asked.push([...items])
      for (let listener of listeners) listener()
      if (error !== null) return { error, ok: false }
      return {
        ok: true,
        results: new Map(
          items.map((item) => [
            item.key,
            addressed(results.get(item.key) ?? { state: 'no_reply' }, item),
          ]),
        ),
      }
    },
    asked,
    fail(next) {
      error = next
    },
    onAsk: (listener) => void listeners.push(listener),
    reply(key, text, { at = now(), html = text, messageId = `fake-message-${newKey()}` } = {}) {
      let request: ConversationMessage = {
        body: '<p>Prosíme o souhlas s užitím děl. Odpovězte <b>Souhlasím</b>.</p>',
        from: `Publikace Vedneměsíčník <${MAILBOX}>`,
        id: `fake-request-${key}`,
        plainBody: 'Prosíme o souhlas s užitím děl. Odpovězte Souhlasím.',
        sentAt: at.subtract({ hours: 1 }),
        subject: '',
        to: '',
      }
      let answer: ConversationMessage = {
        body: html,
        from: '',
        id: messageId,
        plainBody: text,
        sentAt: at,
        subject: '',
        to: MAILBOX,
      }
      let result: CheckedReply = {
        messages: [request, answer],
        reply: { messageId, receivedAt: at, text, threadId: `fake-thread-${key}` },
        state: text === 'Souhlasím' ? 'reply_matches' : 'other_reply',
      }
      results.set(key, result)
      return result
    },
    say: (key, result) => void results.set(key, result),
  }
}
