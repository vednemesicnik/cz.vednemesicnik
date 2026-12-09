import type { Invitation, SendNotice } from './send-notice.server.ts'

/** Whether the fake line takes e-mails or fails them, switched on `/_fake`. */
export type FakeNoticesMode = 'answers' | 'fails'

/**
 * The mail line for the suite and the fake app: every e-mail it took, newest last, and a switch
 * that makes it fail. A failed e-mail is not kept.
 */
export function createFakeNotices() {
  let mode: FakeNoticesMode = 'answers'
  let outbox: Invitation[] = []

  let send: SendNotice = async (notice) => {
    if (mode === 'fails') return { ok: false, reason: 'unavailable' }
    outbox.push(notice)
    return { ok: true }
  }

  return {
    get mode() {
      return mode
    },
    /** What the line took, newest last. */
    get outbox(): readonly Invitation[] {
      return outbox
    },
    send,
    setMode(next: FakeNoticesMode) {
      mode = next
    },
  }
}

export type FakeNotices = ReturnType<typeof createFakeNotices>
