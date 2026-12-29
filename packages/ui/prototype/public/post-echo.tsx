import type { Handle } from 'remix/component'
import { clientEntry, css, ref } from 'remix/component'

export const PostEcho = clientEntry(import.meta.url, function PostEcho(handle: Handle) {
  let said = ''
  return () => (
    <p
      data-echo=""
      mix={[
        css({ fontFamily: 'var(--font-family)' }),
        ref((_node, signal) => {
          document.addEventListener(
            'submit',
            (event) => {
              event.preventDefault()
              let data = new FormData(
                event.target as HTMLFormElement,
                (event as SubmitEvent).submitter,
              )
              said = JSON.stringify([...data.entries()])
              void handle.update()
            },
            { signal },
          )
        }),
      ]}
    >
      Odesláno: {said}
    </p>
  )
})
