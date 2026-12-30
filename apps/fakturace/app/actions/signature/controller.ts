import { createController } from 'remix/router'

import { routes } from '../../routes.ts'
import { savePreference } from './save-preference.ts'
import { saveSignature } from './save-signature.tsx'
import { showSignatureImage } from './show-signature-image.ts'
import { showSignature } from './show-signature.tsx'

/** _Váš podpis_ (`9i`): what a person puts on the documents they issue, and the images of it. */
export default createController(routes.signature, {
  actions: {
    image: showSignatureImage,
    index: showSignature,
    preference: savePreference,
    save: saveSignature,
  },
})
