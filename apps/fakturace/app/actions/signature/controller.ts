import { createController } from 'remix/router'

import { routes } from '../../routes.ts'
import { askIssuerLabel, saveIssuerLabel } from './choose-issuer-label.tsx'
import { saveSignature } from './save-signature.ts'
import { showSignatureImage } from './show-signature-image.ts'
import { showSignature } from './show-signature.ts'

/** _Váš podpis_ (`9i`): what a person puts on the documents they issue, and the images of it. */
export default createController(routes.signature, {
  actions: {
    askIssuerLabel,
    image: showSignatureImage,
    index: showSignature,
    save: saveSignature,
    saveIssuerLabel,
  },
})
