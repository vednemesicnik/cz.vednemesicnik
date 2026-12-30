import type { Cookie } from 'remix/cookie'
import { createController } from 'remix/router'

import { routes } from '../../routes.ts'
import { createSavePreferenceAction } from './save-preference.ts'
import { saveSignature } from './save-signature.tsx'
import { showSignatureImage } from './show-signature-image.ts'
import { showSignature } from './show-signature.tsx'

/** _Váš podpis_ (`9i`): what a person puts on the documents they issue, and the images of it. */
export default function createSignatureController({ themeCookie }: { themeCookie: Cookie }) {
  return createController(routes.signature, {
    actions: {
      image: showSignatureImage,
      index: showSignature,
      preference: createSavePreferenceAction({ themeCookie }),
      save: saveSignature,
    },
  })
}
