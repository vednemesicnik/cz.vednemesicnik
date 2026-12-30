import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { MAX_SIGNATURE_BYTES, SIGNATURE_REFUSED } from '../../../domain/public/settings-form.ts'
import { ghostButton, primaryButton } from '../../../ui/public/button.ts'
import { focusRing } from '../../../ui/public/focus.ts'
import { watchRedraw } from '../../../ui/public/server-redraw.ts'

/**
 * Choosing a signature, looking at it, and only then sending it.
 *
 * The area is the file input — one element, three states, no button beside it doing the same
 * thing (`9i`). Clicking it opens the picker, a file dropped on it is taken the same way, and
 * what arrives is **shown before it is sent**: this is the one field on the screen whose value
 * nobody can judge from what they typed, because they did not type it. A file name says
 * nothing about a transparent background or a crop.
 *
 * So the candidate is a state of its own, and while it is on screen **the stored signature is
 * still the one that prints**. The sentence under the block says so, because no picture can.
 *
 * **Without JavaScript the area still opens the picker** — that is the browser's behaviour,
 * not this island's — and the submit that sends what it opened lives in a `<noscript>` beside
 * this block, so that a browser running a script never has it in the document at all. `9i`
 * draws no button under an empty area, and a hidden one would still be there to find.
 */

/*
 * No fill, and the line one step darker than a control's: a dashed rule reads lighter than
 * the solid one beside it, so `9i` draws it at `neutral-300` where a field's edge sits at
 * `line-control`. The height is a floor rather than a size — the candidate adds a line for
 * the file name and the area may grow by it, but it may never be shorter than the drawing's
 * 86 px, or the states would step under each other.
 */
const areaStyle = css({
  alignItems: 'center',
  border: '1px dashed var(--color-neutral-300)',
  borderRadius: 'var(--radius-md)',
  boxSizing: 'border-box',
  cursor: 'pointer',
  display: 'flex',
  gap: '14px',
  maxWidth: '440px',
  minHeight: '86px',
  padding: '16px',

  ...focusRing,
})

/* Three changes inside the same outline — a colour alone reads as nothing under a dragged
   file, and the area may not grow or shift while a pointer is holding something over it. */
const draggingStyle = css({
  alignItems: 'center',
  background: 'var(--color-accent-100)',
  border: '1px solid var(--color-accent)',
  borderRadius: 'var(--radius-md)',
  boxSizing: 'border-box',
  cursor: 'pointer',
  display: 'flex',
  gap: '14px',
  maxWidth: '440px',
  minHeight: '86px',
  padding: '16px',

  ...focusRing,
})

/*
 * The chequerboard belongs under the image, never under the area: it draws transparency, and
 * only an actual file is transparent. Pinned light and reading `--doc-*` because a signature
 * is an artefact printed on paper — a dark chequer would hide the very thing it reveals.
 */
const previewStyle = css({
  alignItems: 'center',
  background: 'var(--doc-bg)',
  backgroundImage:
    'linear-gradient(45deg, var(--doc-check) 25%, transparent 25%, transparent 75%, var(--doc-check) 75%), linear-gradient(45deg, var(--doc-check) 25%, transparent 25%, transparent 75%, var(--doc-check) 75%)',
  backgroundPosition: '0 0, 7px 7px',
  backgroundSize: '14px 14px',
  colorScheme: 'light',
  display: 'flex',
  flex: 'none',
  height: '54px',
  justifyContent: 'center',
  width: '152px',

  '& img': { display: 'block', maxHeight: '54px', maxWidth: '152px' },
})

const inviteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  minWidth: 0,
})

/* Accent and weight, no underline: `Základ a vstupy → 01 · Odkaz a akční slovo` gives an action
   word its colour and leaves the rule off, and the drawing does the same here. */
const pickStyle = css({ color: 'var(--color-accent-700)', fontWeight: 600 })

/* The same quiet as the invitation under it, because the file name is not the subject — it
   answers *which of the three scans*, and nothing else. */
const fileNameStyle = css({
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
})

/* Bolder and in the accent's ink, so a word read while a file hovers is legible at a glance. */
const dropWordStyle = css({
  color: 'var(--color-accent-800)',
  fontSize: 'var(--font-size-2xs)',
  fontWeight: 600,
  lineHeight: 'var(--line-height-2xs)',
})

/* Sized to nothing rather than hidden: a `display: none` input is out of the tab order, and
   the area would then be a control no keyboard could reach. */
const fileInputStyle = css({
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  height: '1px',
  overflow: 'hidden',
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: '1px',
})

const buttonRowStyle = css({ display: 'flex', gap: '8px', marginTop: '9px' })

/*
 * Two lines under the block, and they keep two different clocks — `9i`, and the rule `9g`
 * states generally: the top one talks about the **act** and is replaced by whatever the act
 * has to say, the bottom one talks about the **paper** and never moves. One line doing both
 * jobs is what made the sentence about printing disappear the moment somebody picked a file.
 *
 * The top line exists in every state, so the block is always two lines tall and nothing
 * under it jumps.
 */
const actStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: '7px 0 0',
  maxWidth: '52ch',
})

/* The same size and the same quiet as the line above — they are told apart by which one
   moves, not by how they look. Never red and never announced: a standing fact is not an
   error, and two alerts would claim two of them. */
const paperStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: '3px 0 0',
  maxWidth: '52ch',
})

const errorStyle = css({
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: '7px 0 0',
  maxWidth: '52ch',
})

/** The condition, as the top line says it while nothing else has anything to report. */
const CONDITION = 'PNG s průhledným pozadím, nejvýš 500 kB.'

/** Where the signature ends up — the bottom line, in every state. */
const ON_PAPER =
  'Tiskne se nad vaším jménem na faktuře, kterou vystavíte — podpis uložený v okamžiku vystavení, ne při psaní konceptu.'

/** Added to it only where nothing else has said it: no signature stored and none waiting. */
const WITHOUT_ONE = 'Bez podpisu se tiskne jen jméno.'

export type SignatureUploadProps = {
  /** The refusal the server gave the last attempt, if this is a re-render after one. */
  serverError?: string
  /**
   * The stored signature's bytes, addressed by content — null when nothing is stored. An object, so
   * that `watchRedraw` can tell the server's answer from a drawing of the island's own.
   */
  stored: { src: string | null }
}

export const SignatureUploadIsland = clientEntry(
  import.meta.url,
  function SignatureUploadIsland(handle: Handle<SignatureUploadProps>) {
    /** The file chosen and not yet sent, with the object URL drawn from it. */
    let candidate: { name: string; url: string } | null = null
    let dragging = false
    let error: string | undefined
    /* The input the form actually submits. A dropped file never reaches it by itself — the
       drop lands on the label, not on the control — so it has to be written in, or *Nahrát*
       would send a form with no file in it. */
    let field: HTMLInputElement | null = null
    let isRedrawn = watchRedraw(handle.props.stored)

    function drop(): void {
      if (candidate !== null) URL.revokeObjectURL(candidate.url)
      candidate = null
    }

    /**
     * Takes a file if it can be sent, and says why when it cannot.
     *
     * A refusal leaves the area exactly as it was: a candidate the server would turn away
     * would offer *Nahrát* on something that cannot be uploaded. The check is a courtesy —
     * `readSignatureUpload` on the server reads the bytes and remains the only judge — so it
     * tests what a browser can see without opening the file.
     */
    function take(file: File | undefined, dropped = false): void {
      dragging = false

      if (file === undefined) return
      if (file.type !== 'image/png' || file.size > MAX_SIGNATURE_BYTES) {
        error = SIGNATURE_REFUSED
        handle.update()
        return
      }

      if (dropped && field !== null) {
        let carrier = new DataTransfer()
        carrier.items.add(file)
        field.files = carrier.files
      }

      drop()
      candidate = { name: file.name, url: URL.createObjectURL(file) }
      error = undefined
      handle.update()
    }

    return () => {
      let { serverError, stored } = handle.props
      let storedSrc = stored.src
      /* The page that answers a form draws this island again rather than anew. An answer without a
         refusal settles the candidate and whatever was said about a file before it. */
      if (isRedrawn(stored) && serverError === undefined) {
        drop()
        error = undefined
        if (field !== null) field.value = ''
      }
      let shown = candidate?.url ?? storedSrc
      let message = error ?? serverError

      return (
        <>
          <label
            mix={[
              dragging ? draggingStyle : areaStyle,
              /* Both handlers guard against the area's own children, because `dragenter`
                 and `dragleave` bubble: without this, moving the pointer from the area onto
                 the image inside it reads as leaving, and the highlight flickers under a
                 hand that never left. Entering while already dragging renders nothing, so
                 the swapped-in text cannot start the churn either. */
              on('dragenter', (event) => {
                event.preventDefault()
                if (dragging) return

                dragging = true
                handle.update()
              }),
              // Without this the browser opens the file instead of handing it over.
              on('dragover', (event) => event.preventDefault()),
              on('dragleave', (event) => {
                let left = event.relatedTarget
                if (left instanceof Node && event.currentTarget.contains(left)) return

                dragging = false
                handle.update()
              }),
              on('drop', (event) => {
                event.preventDefault()
                take(event.dataTransfer?.files[0], true)
              }),
            ]}
          >
            <input
              accept="image/png"
              mix={[
                fileInputStyle,
                ref((node, signal) => {
                  field = node
                  signal.addEventListener('abort', () => {
                    field = null
                  })
                }),
                on('change', (event) => {
                  take(event.currentTarget.files?.[0])
                }),
              ]}
              name="signature"
              type="file"
            />
            {dragging ? (
              <span mix={dropWordStyle}>Pusťte sem PNG</span>
            ) : (
              <>
                {shown === null ? null : (
                  <span mix={previewStyle}>
                    <img
                      alt={candidate === null ? 'Nahraný podpis' : 'Vybraný podpis'}
                      src={shown}
                    />
                  </span>
                )}
                <span mix={inviteStyle}>
                  {candidate === null ? null : <span mix={fileNameStyle}>{candidate.name}</span>}
                  {shown === null ? 'Přetáhněte sem PNG nebo ' : 'Přetáhněte sem jiný PNG nebo '}
                  <span mix={pickStyle}>vyberte soubor</span>
                </span>
              </>
            )}
          </label>

          {/* No row at all when it would be empty: an empty flex box is still 9 px of
              space, and `9i` puts the sentence straight under the area. */}
          {candidate === null && storedSrc === null ? null : (
            <div mix={buttonRowStyle}>
              {candidate === null ? null : (
                <button mix={primaryButton} name="intent" type="submit" value="upload">
                  Nahrát
                </button>
              )}
              {candidate === null ? null : (
                <button
                  mix={[
                    ghostButton,
                    on('click', (event) => {
                      event.preventDefault()
                      // The input as well, or the form would still carry the file it holds.
                      event.currentTarget.form?.reset()
                      drop()
                      handle.update()
                    }),
                  ]}
                  type="button"
                >
                  Zrušit
                </button>
              )}
              {/* Removing what is stored is not an act about the candidate, so it stands down
                  while one is being decided — and there is nothing to remove without one. */}
              {candidate !== null || storedSrc === null ? null : (
                <button mix={ghostButton} name="intent" type="submit" value="remove">
                  Odebrat
                </button>
              )}
            </div>
          )}

          {message === undefined ? (
            <p mix={actStyle}>
              {candidate === null
                ? CONDITION
                : storedSrc === null
                  ? 'Zatím není nahraný — na faktuře se tiskne jen jméno.'
                  : 'Zatím není nahraný — na faktuře je pořád ten uložený.'}
            </p>
          ) : (
            <p mix={errorStyle} role="alert">
              {message}
            </p>
          )}
          <p mix={paperStyle}>
            {candidate === null && storedSrc === null ? `${ON_PAPER} ${WITHOUT_ONE}` : ON_PAPER}
          </p>
        </>
      )
    }
  },
)
