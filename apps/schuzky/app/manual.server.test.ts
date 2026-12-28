import { fileURLToPath } from 'node:url'
import { describeManual } from '@vednemesicnik/server-kit/fixtures/manual.ts'

import { startTestApp } from './test-app.server.ts'

describeManual({
  start: async () => {
    let test = await startTestApp('manual')
    return { close: () => test.close(), get: (path) => test.browser().get(path) }
  },
  staticDirectory: fileURLToPath(new URL('../static', import.meta.url)),
  title: 'Manuál pro pozvané, organizátory a&nbsp;správce',
})
