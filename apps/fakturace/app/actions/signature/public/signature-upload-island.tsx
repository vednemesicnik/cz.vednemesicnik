import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { DropZoneDrop } from '@vednemesicnik/ui/public/drop-zone-drop/component.tsx'
import { DropZoneThumb } from '@vednemesicnik/ui/public/drop-zone-thumb/component.tsx'
import { DropZone } from '@vednemesicnik/ui/public/drop-zone/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FileInput } from '@vednemesicnik/ui/public/file-input/component.tsx'
import { LabelButton } from '@vednemesicnik/ui/public/label-button/component.tsx'
import { SharedHint } from '@vednemesicnik/ui/public/shared-hint/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { MAX_SIGNATURE_BYTES, SIGNATURE_REFUSED } from '../../../domain/public/signature-upload.ts'
import { watchRedraw } from '../../../ui/public/server-redraw.ts'

export type SignatureUploadProps = {
  /** The refusal the server gave the last attempt, if this is a re-render after one. */
  serverError?: string
  /**
   * The stored signature's bytes, addressed by content; `null` when nothing is stored. An object, so
   * that `watchRedraw` can tell the server's answer from a drawing of the island's own.
   */
  stored: { src: string | null }
}

const buttonsStyle = css({ display: 'flex', gap: '8px' })

const zoneStyle = css({ containerType: 'inline-size' })

/* The zone's height is fixed, so a long name ends in an ellipsis after the lines that fit. */
const fileNameStyle = css({
  display: '-webkit-box',
  flex: '1 1 0',
  minWidth: 0,
  overflow: 'hidden',
  overflowWrap: 'anywhere',
  WebkitBoxOrient: 'vertical',
  WebkitLineClamp: 3,
})

const chooseStyle = css({ flex: 'none' })

/* Beside a picture the words fit only in a zone this wide. */
const besidePictureStyle = css({ '@container (width < 34rem)': { display: 'none' } })

/** The box of the picture in the area: a signature is wide and low. */
const PICTURE = { height: 54, width: 152 }

/**
 * The picture of a signature: chosen or dropped, looked at, and only then sent (`9i`). It is the one
 * value nobody can judge before they see it, since a file's name says nothing of its background or its
 * crop. While a chosen file waits, the stored signature is still the one that prints, and the sentence
 * under the area says so.
 *
 * Without script the browser's own chooser stands in the area, and the page has the button that sends
 * the file.
 */
export const SignatureUploadIsland = clientEntry(
  import.meta.url,
  function SignatureUploadIsland(handle: Handle<SignatureUploadProps>) {
    /** The file chosen and not yet sent, with the object URL drawn from it. */
    let candidate: { name: string; url: string } | null = null
    let isOver = false
    let refusal: string | undefined
    /** The server's refusal is about the file sent before, so the next one chosen leaves it behind. */
    let isAnswered = handle.props.serverError !== undefined
    let input: HTMLInputElement | null = null
    let isRedrawn = watchRedraw(handle.props.stored)

    handle.signal.addEventListener('abort', forgetCandidate, { once: true })

    function forgetCandidate(): void {
      if (candidate !== null) URL.revokeObjectURL(candidate.url)
      candidate = null
    }

    /** The input keeps the file the form sends, so a file let go is emptied out of it. */
    function letGo(): void {
      forgetCandidate()
      if (input !== null) input.value = ''
    }

    /**
     * Takes a file that can be sent and says why about one that cannot, which leaves nothing chosen.
     * It tests what a browser sees without opening the file; `readSignatureUpload` on the server
     * reads the bytes and decides.
     */
    function take(file: File | undefined): void {
      isOver = false
      isAnswered = false
      refusal = undefined
      if (file === undefined) {
        letGo()
      } else if (file.type !== 'image/png' || file.size > MAX_SIGNATURE_BYTES) {
        letGo()
        refusal = SIGNATURE_REFUSED
      } else {
        forgetCandidate()
        candidate = { name: file.name, url: URL.createObjectURL(file) }
      }
      handle.update()
    }

    function drag(event: DragEvent, isEntering: boolean): void {
      event.preventDefault()
      if (isOver === isEntering) return
      isOver = isEntering
      handle.update()
    }

    function drop(event: DragEvent): void {
      event.preventDefault()
      let dropped = event.dataTransfer?.files[0]
      if (dropped !== undefined && input !== null) {
        /* The drop lands on the label, so the file is put into the input, which the form sends. */
        let carrier = new DataTransfer()
        carrier.items.add(dropped)
        input.files = carrier.files
      }
      take(dropped)
    }

    function cancel(): void {
      letGo()
      handle.update()
      handle.queueTask(() => input?.focus())
    }

    return () => {
      let { serverError, stored } = handle.props
      /* The page that answers a form draws this island again rather than anew, and the answer settles
         whatever was chosen and said before it. */
      if (isRedrawn(stored)) {
        letGo()
        isAnswered = serverError !== undefined
        refusal = undefined
      }
      let error = refusal ?? (isAnswered ? serverError : undefined)
      let hasPicture = candidate !== null || stored.src !== null

      return (
        <>
          <SharedHint
            hint={tied`Na dokladu se nad vaším jménem vytiskne podpis uložený ve chvíli, kdy fakturu vystavíte. Pokud podpis nemáte nahraný, vytiskne se jen vaše jméno.`}
          >
            <Field
              error={error}
              hint={
                candidate === null
                  ? tied`Soubor PNG, nejvýš 500 kB. Pokud má obrázek pozadí, vytiskne se i s ním.`
                  : tied`Soubor zatím není nahraný. Podpis se použije až po nahrání.`
              }
            >
              <FieldLabel>{tied`Obrázek podpisu`}</FieldLabel>
              {/* A refusal made in the page moves no focus, so a screen reader hears it from here. */}
              <span class="vdm-sr-only" role="alert">
                {refusal}
              </span>
              <DropZone
                isInvalid={error !== undefined}
                isOver={isOver}
                isUsableWithoutScript
                isWrapping={!hasPicture}
                mix={[
                  zoneStyle,
                  on<HTMLLabelElement, 'dragenter'>('dragenter', (event) => drag(event, true)),
                  on<HTMLLabelElement, 'dragover'>('dragover', (event) => drag(event, true)),
                  on<HTMLLabelElement, 'dragleave'>('dragleave', (event) => {
                    let { currentTarget, relatedTarget } = event
                    if (relatedTarget instanceof Node && currentTarget.contains(relatedTarget)) {
                      return
                    }
                    drag(event, false)
                  }),
                  on<HTMLLabelElement, 'drop'>('drop', drop),
                ]}
              >
                <FileInput
                  accept="image/png"
                  autofocus={serverError !== undefined || undefined}
                  mix={[
                    ref((node) => {
                      input = node as HTMLInputElement
                    }),
                    on<HTMLInputElement, 'change'>('change', (event) => {
                      take(event.currentTarget.files?.[0])
                    }),
                  ]}
                  name="signature"
                />
                {isOver ? (
                  <span>{tied`Pusťte sem soubor`}</span>
                ) : (
                  <>
                    {candidate !== null ? (
                      <DropZoneThumb {...PICTURE} alt="Vybraný podpis" src={candidate.url} />
                    ) : stored.src !== null ? (
                      <DropZoneThumb {...PICTURE} alt="Uložený podpis" src={stored.src} />
                    ) : null}
                    {candidate !== null ? (
                      <span mix={fileNameStyle}>{candidate.name}</span>
                    ) : (
                      <>
                        <LabelButton mix={chooseStyle} size="sm" variant="outline">
                          Vybrat soubor
                        </LabelButton>
                        <span mix={hasPicture ? besidePictureStyle : undefined}>
                          <DropZoneDrop>{tied`nebo sem soubor přetáhněte`}</DropZoneDrop>
                        </span>
                      </>
                    )}
                  </>
                )}
              </DropZone>
            </Field>
          </SharedHint>
          {candidate !== null ? (
            <div mix={buttonsStyle}>
              <Button name="intent" size="sm" type="submit" value="upload">
                Nahrát
              </Button>
              <Button mix={on('click', cancel)} size="sm" variant="ghost">
                Zrušit výběr
              </Button>
            </div>
          ) : stored.src !== null ? (
            <div mix={buttonsStyle}>
              <Button name="intent" size="sm" type="submit" value="remove" variant="ghost">
                Odebrat
              </Button>
            </div>
          ) : null}
        </>
      )
    }
  },
)
