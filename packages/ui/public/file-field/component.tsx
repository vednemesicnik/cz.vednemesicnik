import type { Handle } from 'remix/component'
import { clientEntry, on, ref } from 'remix/component'

import { Button } from '../button/component.tsx'
import { DropZoneDrop } from '../drop-zone-drop/component.tsx'
import { DropZone } from '../drop-zone/component.tsx'
import { FieldLabel } from '../field-label/component.tsx'
import { Field } from '../field/component.tsx'
import { FileInput } from '../file-input/component.tsx'
import { FileRow } from '../file-row/component.tsx'
import { fileSize, tooLargeFileText } from '../file-size.ts'
import { LabelButton } from '../label-button/component.tsx'
import { PENDING_WAIT_EVENT } from '../pending-submit/component.tsx'

export type FileFieldProps = {
  /** The server's last refusal of the file; the one chosen before it leaves the field. */
  error?: string
  /** The server's answer puts the focus here. */
  hasFocus?: boolean
  hint: string
  id?: string
  /** The server's answer asks for the file again and says why outside the field. */
  isEmptied?: boolean
  isRequired?: boolean
  label: string
  /** The most bytes the file may have. */
  limit: number
  name: string
  /** Said in the page of a file whose type is none of `types`. */
  typeError: string
  /** The media types the file may have; a new array with every answer (`answered`). */
  types: string[]
}

/**
 * One file in a form, sent with the form: chosen or dropped, then drawn by its name, its size and,
 * for a photo, its picture, with a way to take it out. A file over the limit or of another type is
 * refused as soon as it is chosen, and by the server again. The form's own wait (`PendingSubmit`)
 * locks it. Without script the browser's own chooser stands in the zone and names the file.
 */
export const FileField = clientEntry(
  import.meta.url,
  function FileField(handle: Handle<FileFieldProps>) {
    /* The runtime writes a new answer into the same `handle.props`, so the answer is told by a value
       it brings anew each time, the same refusal twice in a row included. */
    let answered = handle.props.types
    let { error } = handle.props
    let isFromServer = error !== undefined
    let file: File | null = null
    let picture: string | null = null
    let input: HTMLInputElement | null = null
    let removeButton: HTMLElement | null = null
    let isOver = false
    let isWaiting = false

    handle.signal.addEventListener('abort', forgetPicture, { once: true })

    function forgetPicture(): void {
      if (picture !== null) URL.revokeObjectURL(picture)
      picture = null
    }

    /* The input keeps the file the form sends, so a refused one is emptied out of it. */
    function letGo(): void {
      file = null
      forgetPicture()
      if (input !== null) input.value = ''
    }

    function refusalOf(chosen: File): string | null {
      let { limit, typeError, types } = handle.props
      /* A type the browser does not know is left to the server, which reads the content. */
      if (chosen.type !== '' && !types.includes(chosen.type)) return typeError
      return chosen.size > limit ? tooLargeFileText(chosen.size, limit) : null
    }

    function take(chosen: File | undefined, isChosenNow = true): void {
      isOver = false
      isFromServer = false
      let refusal = chosen === undefined ? null : refusalOf(chosen)
      if (chosen === undefined || refusal !== null) {
        letGo()
        error = refusal ?? undefined
        handle.update()
        return
      }
      forgetPicture()
      error = undefined
      file = chosen
      if (chosen.type.startsWith('image/')) picture = URL.createObjectURL(chosen)
      handle.update()
      if (isChosenNow) handle.queueTask(() => removeButton?.focus())
    }

    function drag(event: DragEvent, isEntering: boolean): void {
      event.preventDefault()
      if (isWaiting || isOver === isEntering) return
      isOver = isEntering
      handle.update()
    }

    function drop(event: DragEvent): void {
      event.preventDefault()
      let dropped = event.dataTransfer?.files[0]
      if (isWaiting || input === null || dropped === undefined) {
        isOver = false
        handle.update()
        return
      }
      let one = new DataTransfer()
      one.items.add(dropped)
      input.files = one.files
      take(dropped)
    }

    function remove(): void {
      letGo()
      handle.update()
      handle.queueTask(() => input?.focus())
    }

    return () => {
      let { hasFocus, hint, id, isEmptied, isRequired, label, name, types } = handle.props
      if (types !== answered) {
        answered = types
        if (handle.props.error !== undefined || isEmptied === true) {
          error = handle.props.error
          isFromServer = true
          letGo()
        } else if (isFromServer) {
          error = undefined
          isFromServer = false
        }
      }

      return (
        <Field
          error={error}
          hint={hint}
          id={id}
          isErrorReplacedByNoAnswer={isFromServer}
          isRequired={isRequired}
        >
          <FieldLabel>{label}</FieldLabel>
          {/* A refusal made in the page moves no focus, so a screen reader hears it from here. */}
          <span class="vdm-sr-only" role="alert">
            {isFromServer ? null : error}
          </span>
          <DropZone
            hidden={file !== null}
            isInvalid={error !== undefined}
            isOver={isOver}
            isUsableWithoutScript
            mix={[
              on<HTMLLabelElement, 'dragenter'>('dragenter', (event) => drag(event, true)),
              on<HTMLLabelElement, 'dragover'>('dragover', (event) => drag(event, true)),
              on<HTMLLabelElement, 'dragleave'>('dragleave', (event) => {
                let { currentTarget, relatedTarget } = event
                if (relatedTarget instanceof Node && currentTarget.contains(relatedTarget)) return
                drag(event, false)
              }),
              on<HTMLLabelElement, 'drop'>('drop', drop),
            ]}
          >
            <FileInput
              accept={types.join(',')}
              autofocus={hasFocus === true ? true : undefined}
              mix={[
                on<HTMLInputElement, 'change'>('change', (event) => {
                  take(event.currentTarget.files?.[0])
                }),
                ref((node, signal) => {
                  input = node as HTMLInputElement
                  /* A browser that brings the form back keeps the file in the input. */
                  let kept = input.files?.[0]
                  if (kept !== undefined && file === null) queueMicrotask(() => take(kept, false))
                  document.addEventListener(
                    PENDING_WAIT_EVENT,
                    (event) => {
                      if (!(event.target instanceof Element) || !event.target.contains(node)) return
                      isWaiting = (event as CustomEvent<boolean>).detail
                      handle.update()
                    },
                    { signal },
                  )
                }),
              ]}
              name={name}
            />
            {isOver ? (
              <span>Pusťte sem soubor</span>
            ) : (
              <>
                <LabelButton size="sm" variant="outline">
                  Vybrat soubor
                </LabelButton>
                <DropZoneDrop>nebo sem soubor přetáhněte</DropZoneDrop>
              </>
            )}
          </DropZone>
          {file === null ? null : (
            <FileRow
              meta={fileSize(file.size)}
              name={file.name}
              thumbnail={
                picture === null ? undefined : { alt: 'Náhled vybrané fotky', src: picture }
              }
            >
              <Button
                disabled={isWaiting}
                mix={[
                  on('click', remove),
                  ref((node) => {
                    removeButton = node as HTMLElement
                  }),
                ]}
                size="sm"
                variant="ghost"
              >
                Odebrat<span class="vdm-sr-only"> soubor {file.name}</span>
              </Button>
            </FileRow>
          )}
        </Field>
      )
    }
  },
)
