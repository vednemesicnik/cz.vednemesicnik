import { remember } from '@epic-web/remember'
import { PrismaClient } from '@generated/prisma/client'

import { createDatabaseAdapter } from './create-database-adapter.server'

export const prisma = remember('prisma', () => {
  const client = new PrismaClient({
    adapter: createDatabaseAdapter(process.env.DATABASE_URL as string),
    log: [
      { emit: 'event', level: 'query' },
      { emit: 'stdout', level: 'error' },
      { emit: 'stdout', level: 'warn' },
    ],
  })

  client.$on('query', (event) => {
    console.info(`prisma:query - ${event.duration}ms - ${event.query}`)
  })

  client.$connect()

  return client
})
