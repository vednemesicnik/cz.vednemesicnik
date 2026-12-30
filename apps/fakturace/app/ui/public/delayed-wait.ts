import type { Handle } from 'remix/component'
import { WAIT_DELAY_MS } from '@vednemesicnik/ui/public/own-wait.ts'

/** The wait of a request an island sends itself, drawn only once it takes a moment. */
export type DelayedWait = {
  begin(): void
  end(): void
  /** Whether the island draws its `WaitLine` now. */
  isShown(): boolean
}

/** Keeps the wait of one island and redraws it when the line comes and when it goes. */
export function createDelayedWait(handle: Pick<Handle, 'signal' | 'update'>): DelayedWait {
  let isShown = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function end(): void {
    clearTimeout(timer)
    if (!isShown) return
    isShown = false
    if (!handle.signal.aborted) void handle.update()
  }

  return {
    begin() {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (handle.signal.aborted) return
        isShown = true
        void handle.update()
      }, WAIT_DELAY_MS)
    },
    end,
    isShown: () => isShown,
  }
}
