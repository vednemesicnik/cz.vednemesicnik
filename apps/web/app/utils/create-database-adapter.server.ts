import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'

type Adapter = Awaited<ReturnType<PrismaBetterSqlite3['connect']>>

type AdapterFactory = Pick<
  PrismaBetterSqlite3,
  'adapterName' | 'connect' | 'provider'
>

/** Hands out turns in the order they were asked for. */
const createQueue = () => {
  let lastTurn: Promise<void> = Promise.resolve()

  /** Waits for every turn before this one; the returned function ends it. */
  const takeTurn = async () => {
    const previousTurn = lastTurn
    let endTurn = () => {}
    lastTurn = new Promise((resolve) => {
      endTurn = resolve
    })
    await previousTurn
    return endTurn
  }

  const runInTurn = async <Result>(run: () => Promise<Result>) => {
    const endTurn = await takeTurn()
    try {
      return await run()
    } finally {
      endTurn()
    }
  }

  return { runInTurn, takeTurn }
}

/**
 * The adapter every Prisma client of the web is made with. SQLite has one
 * connection here, and Prisma's own adapter lets a query from outside an open
 * transaction run inside it, so a rollback would undo a write already answered
 * as saved. Here a query waits until the transaction ends, a read too: it would
 * see what is not committed (log 0185).
 *
 * A `$transaction` callback that waits on a query of the outer client waits on
 * itself: it fails at its timeout, and until then every other query waits.
 *
 * `@prisma/adapter-better-sqlite3` 7.11 does the same by itself
 * (prisma/orm#30701); with it, use `PrismaBetterSqlite3` directly.
 *
 * @param url - The database file, as in `DATABASE_URL`.
 */
export const createDatabaseAdapter = (url: string): AdapterFactory => {
  const factory = new PrismaBetterSqlite3({ url })

  const connect = async (): Promise<Adapter> => {
    const adapter = await factory.connect()
    const { runInTurn, takeTurn } = createQueue()

    return {
      adapterName: adapter.adapterName,
      dispose: () => adapter.dispose(),
      executeRaw: (query) => runInTurn(() => adapter.executeRaw(query)),
      executeScript: (script) => runInTurn(() => adapter.executeScript(script)),
      provider: adapter.provider,
      queryRaw: (query) => runInTurn(() => adapter.queryRaw(query)),
      startTransaction: async (isolationLevel) => {
        const endTurn = await takeTurn()

        try {
          const transaction = await adapter.startTransaction(isolationLevel)
          const commit = transaction.commit.bind(transaction)
          const rollback = transaction.rollback.bind(transaction)

          // Prisma sends COMMIT or ROLLBACK as a query of the transaction and
          // calls one of these after it, also when that query failed.
          return Object.assign(transaction, {
            commit: () => commit().finally(endTurn),
            rollback: () => rollback().finally(endTurn),
          })
        } catch (error) {
          endTurn()
          throw error
        }
      },
    }
  }

  return {
    adapterName: factory.adapterName,
    connect,
    provider: factory.provider,
  }
}
