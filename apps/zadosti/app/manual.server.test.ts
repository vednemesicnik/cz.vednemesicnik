import { fileURLToPath } from 'node:url'
import { describeManual } from '@vednemesicnik/server-kit/fixtures/manual.ts'

import { createZadosti } from './zadosti.server.ts'

describeManual({
  start: async () => {
    let app = await createZadosti({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })
    return {
      close: () => app.close(),
      get: (path) => app.fetch(new Request(new URL(path, 'http://localhost'))),
    }
  },
  staticDirectory: fileURLToPath(new URL('../static', import.meta.url)),
  title: 'Manuál k&nbsp;aplikaci Žádosti',
})
