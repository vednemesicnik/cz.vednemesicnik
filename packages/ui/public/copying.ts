import type { Handle } from 'remix/component'

import { tied } from './typography.ts'

/** `fine` and `touch` are a clipboard that refused, by the pointer the sentence is worded for. */
export type CopyStatus = 'copied' | 'fine' | 'idle' | 'touch'

export const COPIED_LABEL = 'Zkopírováno'
/** How long a control says so where it was pressed. */
export const COPIED_MS = 2000

/* When the clipboard refuses, by pointer, as the design system words it for the administration. */
const FAILED_FINE =
  'Zkopírujte označený text pomocí Ctrl+C, na Macu ⌘C — kopírování tlačítkem se nepodařilo.'
const FAILED_TOUCH = tied`Označte celý text a zkopírujte ho — kopírování tlačítkem se nepodařilo.`

/** What a refused copy is, by the pointer the person has. */
export function refusedStatus(): CopyStatus {
  return window.matchMedia('(any-pointer: fine)').matches ? 'fine' : 'touch'
}

/** Selects what the element shows, for the person to copy it by hand. */
export function selectText(shown: HTMLElement): void {
  let selection = window.getSelection()
  if (selection === null) return
  let range = document.createRange()
  range.selectNodeContents(shown)
  selection.removeAllRanges()
  selection.addRange(range)
}

/** How to copy by hand, once the clipboard refused; empty otherwise. */
export function failedSentence(status: CopyStatus): string {
  if (status === 'fine') return FAILED_FINE
  return status === 'touch' ? FAILED_TOUCH : ''
}

/** What a screen reader is told: that it was copied, or how to copy it by hand. */
export function copyReport(status: CopyStatus): string {
  return status === 'copied' ? COPIED_LABEL : failedSentence(status)
}

/**
 * The copying an island does behind its button: after a copy the status is `copied` for 2 s, and
 * when the clipboard refuses, the shown value is selected and the status stays until the person
 * copies it by hand or presses the button again. Another value starts idle.
 *
 * @param handle The island's own handle, updated with every change of the status.
 * @param parts.button The pressed button, which keeps the focus while the value is selected.
 * @param parts.shown The element whose text is selected.
 * @param parts.value What goes to the clipboard.
 */
export function createCopying(
  handle: Pick<Handle, 'queueTask' | 'signal' | 'update'>,
  parts: {
    button: () => HTMLElement | null
    shown: () => HTMLElement | null
    value: () => string
  },
): { copy: () => Promise<void>; status: () => CopyStatus } {
  let status: CopyStatus = 'idle'
  /* What the status is about: the island may stay while the page under it changes, and another
     value has been neither copied nor refused. */
  let statusValue = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  handle.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })

  function change(next: CopyStatus): void {
    status = next
    void handle.update()
  }

  function selectShown(): void {
    let shown = parts.shown()
    if (shown === null) return
    parts.button()?.focus({ preventScroll: true })
    selectText(shown)
  }

  return {
    async copy() {
      clearTimeout(timer)
      status = 'idle'
      let value = parts.value()
      statusValue = value
      try {
        await navigator.clipboard.writeText(value)
      } catch {
        /* After the update, since the value may be shown only now. */
        if (parts.value() === value) handle.queueTask(selectShown)
        change(refusedStatus())
        document.addEventListener('copy', () => change('idle'), {
          once: true,
          signal: handle.signal,
        })
        return
      }
      change('copied')
      timer = setTimeout(() => change('idle'), COPIED_MS)
    },
    status: () => (statusValue === parts.value() ? status : 'idle'),
  }
}
