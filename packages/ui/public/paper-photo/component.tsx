import type { Handle } from 'remix/component'
import { clientEntry, css, on, ref } from 'remix/component'

import { Callout } from '../callout/component.tsx'

export type PaperPhotoProps = {
  alt: string
  /** What stands in place of a photo that did not load. */
  failText: string
  /** The photo at its own address, which a click opens in a new tab. */
  href: string
  /** What the click does, for a reader who hears the link. */
  label: string
}

/*
 * The design system's `.vdm-paper`. The room is that of a page photographed upright and up to
 * 720 px high, whatever the photo is, since its shape is not known until it loads.
 */
const frameStyle = css({
  '--paper-padding': '20px',
  aspectRatio: '3 / 4',
  background: 'var(--bg-tertiary)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  margin: 0,
  maxHeight: '760px',
  position: 'relative',
  width: '100%',
  '@media (max-width: 767.98px)': { '--paper-padding': '12px' },
})

/* Laid over the frame, so the photo's largest size is a length and not a share of itself. */
const roomStyle = css({
  borderRadius: 'inherit',
  display: 'grid',
  gridTemplate: 'minmax(0, 1fr) / minmax(0, 1fr)',
  inset: 0,
  padding: 'var(--paper-padding)',
  placeItems: 'center',
  position: 'absolute',
  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
})

const photoStyle = css({
  background: 'var(--color-white)',
  boxShadow: 'var(--shadow-md)',
  display: 'block',
  maxHeight: '100%',
  maxWidth: '100%',
})

/** A photo of a sheet of paper, whole and in its own shape, on a tinted ground. */
export const PaperPhoto = clientEntry(
  import.meta.url,
  function PaperPhoto(handle: Handle<PaperPhotoProps>) {
    /* By its address: another photo drawn in the same place has not failed. */
    let failedHref: string | null = null

    function fail(): void {
      if (failedHref === handle.props.href) return
      failedHref = handle.props.href
      void handle.update()
    }

    return () => {
      let { alt, failText, href, label } = handle.props
      return (
        <figure data-paper="" mix={frameStyle}>
          {failedHref === href ? (
            <div mix={roomStyle}>
              <Callout tone="error">{failText}</Callout>
            </div>
          ) : (
            <a aria-label={label} href={href} mix={roomStyle} rel="noopener" target="_blank">
              <img
                alt={alt}
                mix={[
                  photoStyle,
                  on('error', fail),
                  /* One that failed before the page was hydrated sends no event any more. */
                  ref((image) => {
                    if (image.complete && image.naturalWidth === 0) queueMicrotask(fail)
                  }),
                ]}
                src={href}
              />
            </a>
          )}
        </figure>
      )
    }
  },
)
